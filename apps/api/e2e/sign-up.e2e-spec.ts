import { sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { attempts, users } from "../src/modules/shared/database/schema";
import { startTestApp, type TestApp } from "./support/test-app";

const ana = {
  firstName: "Ana",
  lastName: "Silva",
  email: "ana@example.com",
  password: "correct horse 1",
  repeatPassword: "correct horse 1",
};
const accepted = { status: "check_your_email" };

describe("POST /api/v1/auth/sign-up (e2e)", () => {
  let test: TestApp;

  beforeAll(async () => {
    test = await startTestApp();
  });

  afterAll(async () => {
    await test.close();
  });

  beforeEach(async () => {
    test.emails.reset();
    await test.database.execute(sql`truncate app.users, app.attempts cascade`);
    test.identity.reset();
  });

  function signUp(body: object | string, ip = "203.0.113.1") {
    return request(test.server)
      .post("/api/v1/auth/sign-up")
      .set("content-type", "application/json")
      .set("x-forwarded-for", ip)
      .send(body);
  }

  /** Signs up and returns how long the answer took, in milliseconds. */
  async function timeToSignUp() {
    const start = performance.now();
    await signUp(ana).expect(202);
    return performance.now() - start;
  }

  function lastToken(): string {
    const link = /http:\/\/web\.test\/auth\/confirm-account\?token=(\S+)/.exec(
      test.emails.sent.at(-1)?.text ?? "",
    );
    return link?.[1] ?? "";
  }

  function confirm(token: string) {
    return request(test.server).post("/api/v1/auth/confirm-account").send({ token });
  }

  async function onlyUser() {
    const rows = await test.database.select().from(users);
    expect(rows).toHaveLength(1);
    return rows[0]!;
  }

  it("saves an unconfirmed account and emails a link that expires", async () => {
    const response = await signUp(ana).expect(202);
    expect(response.body).toEqual(accepted);
    expect(response.headers["set-cookie"]).toBeUndefined();

    const user = await onlyUser();
    expect(user).toMatchObject({
      firstName: "Ana",
      lastName: "Silva",
      email: "ana@example.com",
    });
    expect(test.identity.find(ana.email)).toMatchObject({
      id: user.id,
      password: ana.password,
      isConfirmed: false,
    });

    expect(test.emails.sent).toHaveLength(1);
    expect(test.emails.sent[0]).toMatchObject({
      from: "no-reply@web.test",
      to: "ana@example.com",
      subject: "Confirm your account",
    });
    test.identity.expireTokens();
    expect((await confirm(lastToken())).status).toBe(400);
  });

  it("treats emails that differ in case or spaces as the same account", async () => {
    await signUp(ana).expect(202);
    await signUp({ ...ana, email: "  ANA@Example.com " }).expect(202);
    expect((await onlyUser()).email).toBe("ana@example.com");
  });

  it("lets the latest sign-up replace an unconfirmed one", async () => {
    await signUp(ana).expect(202);
    const oldToken = lastToken();
    const password = "another secret 2";
    const response = await signUp({
      ...ana,
      firstName: "Anna",
      password,
      repeatPassword: password,
    }).expect(202);
    expect(response.body).toEqual(accepted);

    const user = await onlyUser();
    expect(user.firstName).toBe("Anna");
    expect(test.identity.find(ana.email)).toMatchObject({ id: user.id, password });

    expect((await confirm(oldToken)).status).toBe(400);
    expect((await confirm(lastToken())).status).toBe(200);
  });

  it("leaves a confirmed account alone and tells its owner", async () => {
    await signUp(ana).expect(202);
    await confirm(lastToken()).expect(200);
    const before = await onlyUser();
    const account = { ...test.identity.find(ana.email) };
    test.emails.reset();

    const response = await signUp({ ...ana, firstName: "Mallory" }).expect(202);
    expect(response.body).toEqual(accepted);
    expect(await onlyUser()).toEqual(before);
    expect(test.identity.find(ana.email)).toEqual(account);
    expect(test.emails.sent).toHaveLength(1);
    expect(test.emails.sent[0]).toMatchObject({
      to: "ana@example.com",
      subject: "You already have an account",
    });
    // The name comes from the account, not from whoever filled in the form.
    expect(test.emails.sent[0]?.text).toContain("Hi Ana,");
  });

  it("creates one account when two sign-ups arrive together", async () => {
    const responses = await Promise.all([signUp(ana), signUp(ana)]);
    expect(responses.map((response) => response.status)).toEqual([202, 202]);
    expect((await onlyUser()).id).toBe(test.identity.find(ana.email)?.id);
    expect((await confirm(lastToken())).status).toBe(200);
  });

  it.each([
    ["a missing first name", { firstName: undefined }, "firstName"],
    ["a blank last name", { lastName: "   " }, "lastName"],
    ["a 101-character name", { firstName: "a".repeat(101) }, "firstName"],
    ["a name with control characters", { firstName: "Ana\u0000" }, "firstName"],
    ["an invalid email", { email: "ana@" }, "email"],
    ["a weak password", { password: "12345678", repeatPassword: "12345678" }, "password"],
    ["a different repeat password", { repeatPassword: "something else 1" }, "repeatPassword"],
    ["an empty repeat password", { repeatPassword: "" }, "repeatPassword"],
    ["a missing repeat password", { repeatPassword: undefined }, "repeatPassword"],
    ["a value of the wrong type", { email: { $ne: "" } }, "email"],
  ])("rejects %s", async (_name, change, field) => {
    const response = await signUp({ ...ana, ...change }).expect(400);
    expect(response.body).toEqual({
      code: "validation_failed",
      message: expect.any(String),
      fields: { [field]: expect.any(String) },
    });
    expect(test.emails.sent).toEqual([]);
    expect(await test.database.select().from(attempts)).toEqual([]);
  });

  it("reports every invalid field at once", async () => {
    const response = await signUp({ ...ana, firstName: "", repeatPassword: "x" }).expect(400);
    expect(Object.keys(response.body.fields)).toEqual(["firstName", "repeatPassword"]);

    const empty = await signUp({}).expect(400);
    expect(Object.keys(empty.body.fields)).toEqual(Object.keys(ana));

    const blank = await signUp({ ...ana, password: "", repeatPassword: "" }).expect(400);
    expect(Object.keys(blank.body.fields)).toEqual(["password", "repeatPassword"]);
  });

  it("rejects a body that is not JSON without repeating it", async () => {
    const response = await signUp('{"password":"hunter22').expect(400);
    expect(response.body).toEqual({ code: "bad_request", message: expect.any(String) });
    expect(JSON.stringify(response.body)).not.toContain("hunter22");
  });

  it("stops the fourth sign-up for one email, from any address", async () => {
    for (const ip of ["203.0.113.1", "203.0.113.2", "203.0.113.3"]) {
      // eslint-disable-next-line no-await-in-loop -- the order matters
      await signUp(ana, ip).expect(202);
    }
    const response = await signUp(ana, "203.0.113.4").expect(429);
    expect(response.body).toEqual({
      code: "too_many_attempts",
      message: "Too many attempts. Try again later.",
    });
    expect(test.emails.sent).toHaveLength(3);
    await signUp({ ...ana, email: "bia@example.com" }).expect(202);
  });

  it("counts attempts the same way for a confirmed account", async () => {
    await signUp(ana).expect(202);
    await confirm(lastToken()).expect(200);
    await signUp(ana).expect(202);
    await signUp(ana).expect(202);
    const response = await signUp(ana).expect(429);
    expect(response.body.code).toBe("too_many_attempts");
  });

  it("stops the eleventh sign-up from one address, even when sent together", async () => {
    const responses = await Promise.all(
      Array.from({ length: 11 }, (_, index) =>
        signUp({ ...ana, email: `user${index}@example.com` }),
      ),
    );
    const statuses = responses.map((response) => response.status);
    expect(statuses.filter((status) => status === 202)).toHaveLength(10);
    expect(statuses.filter((status) => status === 429)).toHaveLength(1);
    await signUp({ ...ana, email: "other@example.com" }, "203.0.113.2").expect(202);
  });

  it("allows new attempts after an hour and deletes the old ones", async () => {
    const old = new Date(Date.now() - 61 * 60_000);
    await test.database.insert(attempts).values(
      Array.from({ length: 3 }, () => ({
        kind: "sign_up" as const,
        email: ana.email,
        ipAddress: "203.0.113.1",
        createdAt: old,
      })),
    );
    await signUp(ana).expect(202);
    expect(await test.database.select().from(attempts)).toHaveLength(1);
  });

  it("reports an email that could not be sent, and lets the user try again", async () => {
    test.emails.failNext();
    const response = await signUp(ana).expect(503);
    expect(response.body).toEqual({ code: "email_not_sent", message: expect.any(String) });
    expect(test.identity.find(ana.email)?.isConfirmed).toBe(false);
    expect(await test.database.select().from(attempts)).toEqual([]);
    await signUp(ana).expect(202);
    expect(test.emails.sent).toHaveLength(1);
  });

  it("gives the same error when the owner's email cannot be sent", async () => {
    await signUp(ana).expect(202);
    await confirm(lastToken()).expect(200);
    test.emails.failNext();
    const response = await signUp(ana).expect(503);
    expect(response.body.code).toBe("email_not_sent");
  });

  it("can be repeated when the profile could not be saved", async () => {
    await test.database.execute(sql`alter table app.users rename to hidden`);
    const failed = await signUp(ana);
    await test.database.execute(sql`alter table app.hidden rename to users`);
    expect(failed.status).toBe(500);
    expect(test.identity.find(ana.email)).toBeDefined();
    expect(await test.database.select().from(users)).toEqual([]);

    await signUp(ana).expect(202);
    expect((await onlyUser()).id).toBe(test.identity.find(ana.email)?.id);
    await confirm(lastToken()).expect(200);
  });

  it("reports that accounts are unavailable, and does not count the attempt", async () => {
    test.identity.setDown(true);
    const response = await signUp(ana).expect(503);
    expect(response.body).toEqual({ code: "auth_unavailable", message: expect.any(String) });
    expect(await test.database.select().from(attempts)).toEqual([]);
    expect(test.emails.sent).toEqual([]);
  });

  it("takes at least half a second, with or without an account", async () => {
    expect(await timeToSignUp()).toBeGreaterThan(495);
    await confirm(lastToken()).expect(200);
    expect(await timeToSignUp()).toBeGreaterThan(495);
  });
});
