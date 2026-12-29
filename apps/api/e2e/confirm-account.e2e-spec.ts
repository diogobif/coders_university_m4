import type { LoggerService } from "@nestjs/common";
import { sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { hashToken } from "../src/modules/auth/domain/secret-token";
import { sessions, users } from "../src/modules/shared/database/schema";
import { startTestApp, type TestApp } from "./support/test-app";
import { addAccount } from "./support/users";

const DAY = 24 * 60 * 60 * 1000;
const invalidLink = {
  code: "invalid_link",
  message: "This link is invalid, expired, or already used.",
};

const logged: string[] = [];
const record = (...values: unknown[]) => void logged.push(values.map(String).join(" "));
const logger: LoggerService = { log: record, error: record, warn: record };

/** Adds an unconfirmed user and returns the token of the link in their email. */
async function addPendingUser(test: TestApp): Promise<string> {
  const { email } = await addAccount(test, { isConfirmed: false });
  return (await test.identity.createConfirmationToken(email))!.token;
}

function confirm(test: TestApp, body: object) {
  return request(test.server).post("/api/v1/auth/confirm-account").send(body);
}

describe("POST /api/v1/auth/confirm-account (e2e)", () => {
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

  async function expectNothingChanged() {
    expect(test.identity.find("ana@example.com")?.isConfirmed).toBe(false);
    expect(await test.database.select().from(sessions)).toEqual([]);
  }

  it("confirms the account from the link in the email and signs the user in", async () => {
    await request(test.server)
      .post("/api/v1/auth/sign-up")
      .send({
        firstName: "Ana",
        lastName: "Silva",
        email: "ana@example.com",
        password: "correct horse 1",
        repeatPassword: "correct horse 1",
      })
      .expect(202);
    const token = /token=(\S+)/.exec(test.emails.sent.at(-1)?.text ?? "")?.[1] ?? "";
    await expectNothingChanged();

    const response = await confirm(test, { token }).expect(200);
    expect(response.body).toEqual({ status: "confirmed" });
    expect(test.identity.find("ana@example.com")?.isConfirmed).toBe(true);

    const [session] = await test.database.select().from(sessions);
    const cookie = String(response.headers["set-cookie"]);
    const sessionToken = /^session=([\w-]{43});/.exec(cookie)?.[1] ?? "";
    expect(cookie).toBe(
      `session=${sessionToken}; Path=/; Expires=${session!.expiresAt.toUTCString()}; HttpOnly; SameSite=Lax`,
    );
    expect(session!.expiresAt.getTime() - session!.createdAt.getTime()).toBe(7 * DAY);
    expect(session!.tokenHash).toBe(hashToken(sessionToken));

    await request(test.server)
      .get("/api/v1/auth/session")
      .set("cookie", `session=${sessionToken}`)
      .expect(200);
    expect(logged.join("\n")).not.toContain(token);
    expect(logged.join("\n")).not.toContain(sessionToken);
  });

  it("works only once", async () => {
    const token = await addPendingUser(test);
    await confirm(test, { token }).expect(200);
    const response = await confirm(test, { token }).expect(400);
    expect(response.body).toEqual(invalidLink);
    expect(response.headers["set-cookie"]).toBeUndefined();
    expect(await test.database.select().from(sessions)).toHaveLength(1);
  });

  it("works once when the button is pressed twice at the same time", async () => {
    const token = await addPendingUser(test);
    const responses = await Promise.all([confirm(test, { token }), confirm(test, { token })]);
    expect(responses.map(({ status }) => status).toSorted()).toEqual([200, 400]);
    expect(await test.database.select().from(sessions)).toHaveLength(1);
  });

  it("rejects an expired link", async () => {
    const token = await addPendingUser(test);
    test.identity.expireTokens();
    expect((await confirm(test, { token }).expect(400)).body).toEqual(invalidLink);
    await expectNothingChanged();
  });

  it.each([
    ["changed", { token: "A".repeat(43) }],
    ["empty", { token: "" }],
    ["missing", {}],
    ["wrongly typed", { token: { $ne: "" } }],
  ])("rejects a %s token", async (_name, body) => {
    await addPendingUser(test);
    const response = await confirm(test, body).expect(400);
    expect(response.body).toEqual(invalidLink);
    expect(response.headers["set-cookie"]).toBeUndefined();
    await expectNothingChanged();
  });

  it("reports that accounts are unavailable, and keeps the link usable", async () => {
    const token = await addPendingUser(test);
    test.identity.setDown(true);
    expect((await confirm(test, { token }).expect(503)).body.code).toBe("auth_unavailable");
    test.identity.setDown(false);
    expect((await confirm(test, { token })).status).toBe(200);
  });

  it("deletes the profile and sessions with the account", async () => {
    await confirm(test, { token: await addPendingUser(test) }).expect(200);
    await test.database.execute(sql`delete from auth.users`);
    expect(await test.database.select().from(users)).toEqual([]);
    expect(await test.database.select().from(sessions)).toEqual([]);
  });

  it("is refused from another site and keeps the link usable", async () => {
    const token = await addPendingUser(test);
    await confirm(test, { token }).set("origin", "http://evil.test").expect(403);
    await expectNothingChanged();
    const response = await confirm(test, { token }).set("origin", "http://web.test");
    expect(response.status).toBe(200);
  });
});

describe("the session cookie in production (e2e)", () => {
  let test: TestApp;

  beforeAll(async () => {
    test = await startTestApp({
      environment: {
        APP_ENV: "production",
        WEB_URL: "https://web.test",
        RESEND_API_KEY: "unused",
        SUPABASE_URL: "http://storage.test",
        SUPABASE_SECRET_KEY: "unused",
      },
    });
  });

  afterAll(async () => {
    await test.close();
  });

  it("is secure and belongs to exactly one host", async () => {
    const token = await addPendingUser(test);
    const response = await confirm(test, { token }).expect(200);
    const cookie = String(response.headers["set-cookie"]);
    expect(cookie).toMatch(
      /^__Host-session=[\w-]{43}; Path=\/; Expires=[^;]+; HttpOnly; Secure; SameSite=Lax$/,
    );
    await request(test.server)
      .get("/api/v1/auth/session")
      .set("cookie", cookie.split(";")[0]!)
      .expect(200);
  });
});
