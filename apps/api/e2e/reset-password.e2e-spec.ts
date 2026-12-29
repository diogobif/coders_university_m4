import type { LoggerService } from "@nestjs/common";
import { eq, sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createSession } from "../src/modules/auth/domain/session";
import { DrizzleSessions } from "../src/modules/auth/infrastructure/drizzle-sessions";
import { sessions } from "../src/modules/shared/database/schema";
import { AuthUnavailableError } from "../src/modules/shared/http/auth-unavailable.error";
import { startTestApp, type TestApp } from "./support/test-app";
import { addAccount } from "./support/users";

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

  beforeAll(async () => {
    test = await startTestApp({ logger });
  });

  afterAll(async () => {
    await test.close();
  });

  beforeEach(async () => {
    logged.length = 0;
    await test.database.execute(sql`truncate app.users, app.attempts cascade`);
    test.identity.reset();
  });

  /** Adds a user with a link, and returns the link's token. */
  async function addUserWithLink() {
    const user = await addAccount(test, { password: oldPassword });
    return { user, token: (await test.identity.createResetToken(email))! };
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

  function expectOldPassword() {
    expect(test.identity.find(email)?.password).toBe(oldPassword);
  }

  it("changes the password with the link from the email", async () => {
    await addAccount(test, { password: oldPassword });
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
    expectOldPassword();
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
    const other = await addAccount(test, { email: "bia@example.com" });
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
    const check = vi.spyOn(test.identity, "checkPassword").mockImplementationOnce(async () => {
      await reset({ token, ...form }).expect(200);
      return "correct";
    });
    const response = await signIn(oldPassword);
    check.mockRestore();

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
    expectOldPassword();
  });

  it("rejects an expired link", async () => {
    const { token } = await addUserWithLink();
    test.identity.expireTokens();
    expect((await validate({ token }).expect(400)).body).toEqual(invalidLink);
    expect((await reset({ token, ...form }).expect(400)).body).toEqual(invalidLink);
    expectOldPassword();
  });

  it("rejects a confirmation link, which still confirms the account", async () => {
    await addAccount(test, { password: oldPassword, isConfirmed: false });
    const { token } = (await test.identity.createConfirmationToken(email))!;
    expect((await validate({ token }).expect(400)).body).toEqual(invalidLink);
    expect((await reset({ token, ...form }).expect(400)).body).toEqual(invalidLink);
    expectOldPassword();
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
    expectOldPassword();
    await reset({ token, ...form }).expect(200);
  });

  it("is refused from another site and keeps the link usable", async () => {
    const { token } = await addUserWithLink();
    await reset({ token, ...form })
      .set("origin", "http://evil.test")
      .expect(403);
    expectOldPassword();
    const response = await reset({ token, ...form }).set("origin", "http://web.test");
    expect(response.status).toBe(200);
  });

  it("changes nothing when a step fails, and logs and returns nothing sensitive", async () => {
    const { user, token } = await addUserWithLink();
    await test.database.execute(sql`alter table app.sessions rename to hidden`);
    const failed = await reset({ token, ...form });
    await test.database.execute(sql`alter table app.hidden rename to sessions`);
    expect(failed.status).toBe(500);
    expect(logged.join("\n")).toContain("Database query failed");
    expectOldPassword();

    // The link was used up, so the user needs a new one.
    expect((await reset({ token, ...form })).status).toBe(400);
    const cookie = await startSession(user.id);
    const next = (await test.identity.createResetToken(email))!;
    const refuse = vi
      .spyOn(test.identity, "setPassword")
      .mockRejectedValueOnce(new AuthUnavailableError("down"));
    const unavailable = await reset({ token: next, ...form });
    refuse.mockRestore();
    expect(unavailable.status).toBe(503);
    expectOldPassword();
    expect((await checkSession(cookie)).status).toBe(200);

    const last = (await test.identity.createResetToken(email))!;
    const changed = await reset({ token: last, ...form }).expect(200);
    const output = [...logged, failed.text, unavailable.text, changed.text].join("\n");
    for (const secret of [password, token, next, last, email]) {
      expect(output).not.toContain(secret);
    }
  });
});
