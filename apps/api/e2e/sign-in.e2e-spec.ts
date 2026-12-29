import type { LoggerService } from "@nestjs/common";
import { sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { attempts, sessions } from "../src/modules/shared/database/schema";
import { startTestApp, type TestApp } from "./support/test-app";
import { addAccount } from "./support/users";

const email = "ana@example.com";
const password = "correct horse 1";
const invalidCredentials = {
  code: "invalid_credentials",
  message: "The email or password is incorrect.",
};
const tooManyAttempts = {
  code: "too_many_attempts",
  message: "Too many attempts. Try again later.",
};

const logged: string[] = [];
const record = (...values: unknown[]) => void logged.push(values.map(String).join(" "));
const logger: LoggerService = { log: record, error: record, warn: record };

describe("POST /api/v1/auth/sign-in (e2e)", () => {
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

  function signIn(body: object, ip = "203.0.113.1") {
    return request(test.server).post("/api/v1/auth/sign-in").set("x-forwarded-for", ip).send(body);
  }

  async function signedInCookie(credentials = { email, password }) {
    const response = await signIn(credentials).expect(200);
    return String(response.headers["set-cookie"]).split(";")[0]!;
  }

  function checkSession(cookie: string) {
    return request(test.server).get("/api/v1/auth/session").set("cookie", cookie);
  }

  function addFailures(total: number, change: Partial<typeof attempts.$inferInsert> = {}) {
    return test.database.insert(attempts).values(
      Array.from({ length: total }, () => ({
        kind: "sign_in" as const,
        email,
        ipAddress: "203.0.113.1",
        ...change,
      })),
    );
  }

  it("starts a session for a confirmed user", async () => {
    await addAccount(test);
    const response = await signIn({ email: "  ANA@Example.com ", password }).expect(200);
    expect(response.body).toEqual({ status: "signed_in" });
    const cookie = String(response.headers["set-cookie"]);
    expect(cookie).toMatch(/^session=[\w-]{43}; Path=\/; Expires=[^;]+; HttpOnly; SameSite=Lax$/);
    const { body } = await checkSession(cookie.split(";")[0]!).expect(200);
    expect(body.user.email).toBe(email);
  });

  it("gives the same answer for an unknown email and a wrong password", async () => {
    await addAccount(test);
    const wrong = await signIn({ email, password: "wrong" }).expect(401);
    const unknown = await signIn({ email: "bia@example.com", password }).expect(401);
    expect(wrong.body).toEqual(invalidCredentials);
    expect(unknown.body).toEqual(invalidCredentials);
    expect({ ...wrong.headers, date: "" }).toEqual({ ...unknown.headers, date: "" });
    expect(wrong.headers["set-cookie"]).toBeUndefined();
  });

  it("takes at least half a second to refuse, for every reason", async () => {
    await addAccount(test);
    await addAccount(test, { email: "bia@example.com", isConfirmed: false });
    for (const [address, typed, status] of [
      [email, "wrong", 401],
      ["nobody@example.com", "wrong", 401],
      ["bia@example.com", password, 403],
    ] as const) {
      const start = performance.now();
      // eslint-disable-next-line no-await-in-loop -- measured one by one
      await signIn({ email: address, password: typed }).expect(status);
      expect(performance.now() - start).toBeGreaterThan(495);
    }
  });

  it("does not accept a password that only matches in its first 72 bytes", async () => {
    const longest = `${"a".repeat(71)}1`;
    await addAccount(test, { password: longest });
    // Supabase would accept the longer password, so it must not be asked.
    const check = vi.spyOn(test.identity, "checkPassword").mockResolvedValueOnce("correct");
    expect((await signIn({ email, password: `${longest}x` })).status).toBe(401);
    expect(check).not.toHaveBeenCalled();
    check.mockRestore();
    expect((await signIn({ email, password: longest })).status).toBe(200);
  });

  it("asks an unconfirmed user to confirm only when the password is correct", async () => {
    await addAccount(test, { isConfirmed: false });
    expect((await signIn({ email, password: "wrong" }).expect(401)).body).toEqual(
      invalidCredentials,
    );
    const response = await signIn({ email, password }).expect(403);
    expect(response.body).toEqual({
      code: "account_not_confirmed",
      message: "Confirm your email before you sign in.",
    });
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(await test.database.select().from(sessions)).toEqual([]);
  });

  it("blocks an email after 5 failures, even with the correct password", async () => {
    await addAccount(test);
    for (let failure = 1; failure <= 5; failure++) {
      // eslint-disable-next-line no-await-in-loop -- the order matters
      await signIn({ email, password: "wrong" }, `203.0.113.${failure}`).expect(401);
    }
    const response = await signIn({ email, password }, "203.0.113.9").expect(429);
    expect(response.body).toEqual(tooManyAttempts);
    expect(response.headers["set-cookie"]).toBeUndefined();

    const old = new Date(Date.now() - 16 * 60_000);
    await test.database.update(attempts).set({ createdAt: old });
    await signIn({ email, password }).expect(200);
  });

  it("blocks an email without an account in the same way", async () => {
    await addFailures(4);
    expect((await signIn({ email, password }).expect(401)).body).toEqual(invalidCredentials);
    expect((await signIn({ email, password }).expect(429)).body).toEqual(tooManyAttempts);
  });

  it("blocks an IP address after 20 failures, and no other address", async () => {
    await addAccount(test);
    await addFailures(19, { email: "someone@example.com" });
    await signIn({ email: "bia@example.com", password }).expect(401);
    expect((await signIn({ email, password })).status).toBe(429);
    expect((await signIn({ email, password }, "203.0.113.2")).status).toBe(200);
  });

  it("does not let simultaneous guesses pass the limit", async () => {
    await addAccount(test);
    const responses = await Promise.all(
      Array.from({ length: 8 }, () => signIn({ email, password: "wrong" })),
    );
    const statuses = responses.map(({ status }) => status);
    expect(statuses.filter((status) => status === 401)).toHaveLength(5);
    expect(statuses.filter((status) => status === 429)).toHaveLength(3);
  });

  it("clears the failures of the email after a success, and counts no success", async () => {
    await addAccount(test);
    await addFailures(4);
    await addFailures(1, { email: "someone@example.com" });
    await signIn({ email, password }).expect(200);
    const rest = await test.database.select().from(attempts);
    expect(rest.map((attempt) => attempt.email)).toEqual(["someone@example.com"]);
  });

  it.each([
    ["a missing email", { email: undefined }, "email"],
    ["an invalid email", { email: "ana@" }, "email"],
    ["a missing password", { password: undefined }, "password"],
    ["an empty password", { password: "" }, "password"],
    ["a value of the wrong type", { password: { $ne: "" } }, "password"],
  ])("rejects %s", async (_name, change, field) => {
    const response = await signIn({ email, password, ...change }).expect(400);
    expect(response.body).toEqual({
      code: "validation_failed",
      message: expect.any(String),
      fields: { [field]: expect.any(String) },
    });
    expect(await test.database.select().from(attempts)).toEqual([]);
  });

  it("keeps the current session after a failed sign-in", async () => {
    await addAccount(test);
    const cookie = await signedInCookie();
    await signIn({ email, password: "wrong" }).set("cookie", cookie).expect(401);
    expect((await checkSession(cookie)).status).toBe(200);
  });

  it("reports that accounts are unavailable, without counting it or ending a session", async () => {
    await addAccount(test);
    const cookie = await signedInCookie();
    test.identity.setDown(true);
    const response = await signIn({ email, password }).expect(503);
    expect(response.body).toEqual({ code: "auth_unavailable", message: expect.any(String) });
    expect(await test.database.select().from(attempts)).toEqual([]);
    expect((await checkSession(cookie)).status).toBe(200);
  });

  it("is refused from another site", async () => {
    await addAccount(test);
    await signIn({ email, password }).set("origin", "http://evil.test").expect(403);
    expect(await test.database.select().from(sessions)).toEqual([]);
  });

  it("logs and returns nothing sensitive", async () => {
    await addAccount(test);
    const wrong = await signIn({ email, password: "wrong secret" });
    const right = await signIn({ email, password });
    const token = /session=([\w-]{43})/.exec(String(right.headers["set-cookie"]))![1]!;

    await test.database.execute(sql`alter table app.sessions rename to hidden`);
    const failed = await signIn({ email, password });
    await test.database.execute(sql`alter table app.hidden rename to sessions`);
    expect(failed.status).toBe(500);
    expect(logged.join("\n")).toContain("Database query failed");

    const output = [...logged, wrong.text, right.text, failed.text].join("\n");
    for (const secret of [password, "wrong secret", token, email]) {
      expect(output).not.toContain(secret);
    }
    // The user did nothing wrong, so the failure does not count.
    expect(await test.database.select().from(attempts)).toEqual([]);
  });
});
