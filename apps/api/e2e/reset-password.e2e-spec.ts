import type { LoggerService } from "@nestjs/common";
import { compare, hash } from "bcrypt";
import { eq, sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { PASSWORD_HASHER, type PasswordHasher } from "../src/modules/auth/application/ports";
import { createEmailToken } from "../src/modules/auth/domain/email-token";
import { createSession } from "../src/modules/auth/domain/session";
import { DrizzleSessions } from "../src/modules/auth/infrastructure/drizzle-sessions";
import { emailTokens, sessions, users } from "../src/modules/shared/database/schema";
import { startTestApp, type TestApp } from "./support/test-app";
import { addUser } from "./support/users";

const email = "ana@example.com";
const oldPassword = "correct horse 1";
const password = "another secret 2";
const form = { password, repeatPassword: password };
const invalidLink = {
  code: "invalid_link",
  message: "This link is invalid, expired, or already used.",
};

const logged: string[] = [];
const record = (...values: unknown[]) => void logged.push(values.map(String).join(" "));
const logger: LoggerService = { log: record, error: record, warn: record };

describe("resetting a password (e2e)", () => {
  let test: TestApp;
  let oldHash: string;

  beforeAll(async () => {
    test = await startTestApp({ logger });
    // A low cost keeps the tests quick.
    oldHash = await hash(oldPassword, 4);
  });

  afterAll(async () => {
    await test.close();
  });

  beforeEach(async () => {
    logged.length = 0;
    await test.database.execute(sql`truncate app.users, app.attempts cascade`);
  });

  /** Adds a user with a link, and returns the link's token. */
  async function addUserWithLink({
    purpose = "reset_password",
    createdAt,
  }: { purpose?: "reset_password" | "confirm_account"; createdAt?: Date } = {}) {
    const user = await addUser(test.database, {
      passwordHash: oldHash,
      ...(purpose === "confirm_account" && { confirmedAt: null }),
    });
    const { token, ...stored } = createEmailToken(createdAt);
    await test.database.insert(emailTokens).values({ ...stored, userId: user.id, purpose });
    return { user, token };
  }

  async function startSession(userId: string) {
    const session = createSession();
    await new DrizzleSessions(test.database).start(userId, session);
    return `session=${session.token}`;
  }

  function validate(body: object) {
    return request(test.server).post("/api/v1/auth/reset-password/validate").send(body);
  }

  function reset(body: object) {
    return request(test.server).post("/api/v1/auth/reset-password").send(body);
  }

  function signIn(typedPassword: string) {
    return request(test.server)
      .post("/api/v1/auth/sign-in")
      .send({ email, password: typedPassword });
  }

  function checkSession(cookie: string) {
    return request(test.server).get("/api/v1/auth/session").set("cookie", cookie);
  }

  async function expectOldPassword() {
    const [user] = await test.database.select().from(users).where(eq(users.email, email));
    expect(user?.passwordHash).toBe(oldHash);
  }

  it("changes the password with the link from the email", async () => {
    await addUser(test.database, { passwordHash: oldHash });
    test.emails.reset();
    await request(test.server).post("/api/v1/auth/forgot-password").send({ email }).expect(202);
    await test.finishBackgroundTasks();
    const token = /reset-password\?token=(\S+)/.exec(test.emails.sent[0]?.text ?? "")?.[1];

    const checked = await validate({ token }).expect(200);
    expect(checked.body).toEqual({ status: "valid" });
    const response = await reset({ token, ...form }).expect(200);
    expect(response.body).toEqual({ status: "password_changed" });

    expect((await signIn(oldPassword)).status).toBe(401);
    expect((await signIn(password)).status).toBe(200);
  });

  it("can be validated many times without using up the link", async () => {
    const { token } = await addUserWithLink();
    await validate({ token }).expect(200);
    await validate({ token }).expect(200);
    await expectOldPassword();
    expect((await reset({ token, ...form })).status).toBe(200);
  });

  it("works only once", async () => {
    const { token } = await addUserWithLink();
    await reset({ token, ...form }).expect(200);
    const later = { password: "a third secret 3", repeatPassword: "a third secret 3" };
    expect((await reset({ token, ...later }).expect(400)).body).toEqual(invalidLink);
    expect((await validate({ token }).expect(400)).body).toEqual(invalidLink);
    expect((await signIn(password)).status).toBe(200);
  });

  it("works once when the form is sent twice at the same time", async () => {
    const { token } = await addUserWithLink();
    const responses = await Promise.all([reset({ token, ...form }), reset({ token, ...form })]);
    expect(responses.map(({ status }) => status).toSorted()).toEqual([200, 400]);
  });

  it("ends the user's session and clears the cookie, but starts no new session", async () => {
    const { user, token } = await addUserWithLink();
    const other = await addUser(test.database, { email: "bia@example.com" });
    const cookie = await startSession(user.id);
    const otherCookie = await startSession(other.id);

    const response = await reset({ token, ...form })
      .set("cookie", cookie)
      .expect(200);
    expect(String(response.headers["set-cookie"])).toBe(
      "session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax",
    );
    expect((await checkSession(cookie).expect(401)).body.code).toBe("not_signed_in");
    expect((await checkSession(otherCookie)).status).toBe(200);
    expect(
      await test.database.select().from(sessions).where(eq(sessions.userId, user.id)),
    ).toMatchObject([{ endedAt: expect.any(Date), endReason: "password_reset" }]);
  });

  it("starts no session for a sign-in that checked the old password just before", async () => {
    const { token } = await addUserWithLink();
    const hasher = test.app.get<PasswordHasher>(PASSWORD_HASHER);
    const matches = vi.spyOn(hasher, "matches").mockImplementationOnce(async (typed, stored) => {
      const isMatch = await compare(typed, stored!);
      await reset({ token, ...form }).expect(200);
      return isMatch;
    });
    const response = await signIn(oldPassword);
    matches.mockRestore();

    expect(response.status).toBe(401);
    expect(response.body.code).toBe("invalid_credentials");
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(await test.database.select().from(sessions)).toEqual([]);
  });

  it.each([
    ["changed", { token: "A".repeat(43) }],
    ["empty", { token: "" }],
    ["missing", {}],
    ["wrongly typed", { token: { $ne: "" } }],
  ])("rejects a %s token", async (_name, body) => {
    await addUserWithLink();
    expect((await validate(body).expect(400)).body).toEqual(invalidLink);
    const response = await reset({ ...body, ...form }).expect(400);
    expect(response.body).toEqual(invalidLink);
    expect(response.headers["set-cookie"]).toBeUndefined();
    await expectOldPassword();
  });

  it("rejects an expired link", async () => {
    const { token } = await addUserWithLink({ createdAt: new Date(Date.now() - 61 * 60_000) });
    expect((await validate({ token }).expect(400)).body).toEqual(invalidLink);
    expect((await reset({ token, ...form }).expect(400)).body).toEqual(invalidLink);
    await expectOldPassword();
  });

  it("rejects a confirmation link, which still confirms the account", async () => {
    const { token } = await addUserWithLink({ purpose: "confirm_account" });
    expect((await validate({ token }).expect(400)).body).toEqual(invalidLink);
    expect((await reset({ token, ...form }).expect(400)).body).toEqual(invalidLink);
    await expectOldPassword();
    await request(test.server).post("/api/v1/auth/confirm-account").send({ token }).expect(200);
  });

  it("is not accepted as a confirmation link", async () => {
    const { token } = await addUserWithLink();
    const response = await request(test.server)
      .post("/api/v1/auth/confirm-account")
      .send({ token });
    expect(response.status).toBe(400);
  });

  it.each([
    ["a weak password", { password: "12345678", repeatPassword: "12345678" }, ["password"]],
    ["a different repeat password", { repeatPassword: "something 1" }, ["repeatPassword"]],
    ["empty fields", { password: "", repeatPassword: "" }, ["password", "repeatPassword"]],
    [
      "missing fields",
      { password: undefined, repeatPassword: undefined },
      ["password", "repeatPassword"],
    ],
  ])("rejects %s and keeps the link usable", async (_name, change, fields) => {
    const { token } = await addUserWithLink();
    const response = await reset({ token, ...form, ...change }).expect(400);
    expect(response.body.code).toBe("validation_failed");
    expect(Object.keys(response.body.fields)).toEqual(fields);
    await expectOldPassword();
    await reset({ token, ...form }).expect(200);
  });

  it("is refused from another site and keeps the link usable", async () => {
    const { token } = await addUserWithLink();
    await reset({ token, ...form })
      .set("origin", "http://evil.test")
      .expect(403);
    await expectOldPassword();
    const response = await reset({ token, ...form }).set("origin", "http://web.test");
    expect(response.status).toBe(200);
  });

  it("changes nothing when a step fails, and logs and returns nothing sensitive", async () => {
    const { token } = await addUserWithLink();
    await test.database.execute(sql`alter table app.sessions rename to hidden`);
    const failed = await reset({ token, ...form });
    await test.database.execute(sql`alter table app.hidden rename to sessions`);
    expect(failed.status).toBe(500);
    expect(logged.join("\n")).toContain("Database query failed");
    await expectOldPassword();

    const changed = await reset({ token, ...form }).expect(200);
    const [user] = await test.database.select().from(users);
    const output = [...logged, failed.text, changed.text].join("\n");
    for (const secret of [password, token, user!.passwordHash, email]) {
      expect(output).not.toContain(secret);
    }
  });
});
