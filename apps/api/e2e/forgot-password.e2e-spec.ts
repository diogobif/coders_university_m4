import type { LoggerService } from "@nestjs/common";
import { sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { createSession } from "../src/modules/auth/domain/session";
import { DrizzleSessions } from "../src/modules/auth/infrastructure/drizzle-sessions";
import { attempts, sessions, users } from "../src/modules/shared/database/schema";
import { startTestApp, type TestApp } from "./support/test-app";
import { addAccount } from "./support/users";

const email = "ana@example.com";
const accepted = { status: "check_your_email" };

const logged: string[] = [];
const record = (...values: unknown[]) => void logged.push(values.map(String).join(" "));
const logger: LoggerService = { log: record, error: record, warn: record };

describe("POST /api/v1/auth/forgot-password (e2e)", () => {
  let test: TestApp;

  beforeAll(async () => {
    test = await startTestApp({ logger });
  });

  afterAll(async () => {
    await test.close();
  });

  beforeEach(async () => {
    await test.finishBackgroundTasks();
    logged.length = 0;
    test.emails.reset();
    await test.database.execute(sql`truncate app.users, app.attempts cascade`);
    test.identity.reset();
  });

  function ask(body: object, ip = "203.0.113.1") {
    return request(test.server)
      .post("/api/v1/auth/forgot-password")
      .set("x-forwarded-for", ip)
      .send(body);
  }

  /** Sends the request, and waits for the work that continues after the answer. */
  async function askAndFinish(body: object, ip?: string) {
    const response = await ask(body, ip);
    await test.finishBackgroundTasks();
    return response;
  }

  function validate(token: string) {
    return request(test.server).post("/api/v1/auth/reset-password/validate").send({ token });
  }

  function lastToken(page: string): string {
    const text = test.emails.sent.at(-1)?.text ?? "";
    return (
      new RegExp(`http://web\\.test/auth/${page}\\?token=([0-9a-f]{56})`).exec(text)?.[1] ?? ""
    );
  }

  it("emails a confirmed user a link that expires", async () => {
    await addAccount(test);
    const response = await askAndFinish({ email: "  ANA@Example.com " });
    expect(response.status).toBe(202);
    expect(response.body).toEqual(accepted);

    expect(test.emails.sent).toHaveLength(1);
    expect(test.emails.sent[0]).toMatchObject({ to: email, subject: "Reset your password" });
    const token = lastToken("reset-password");
    expect((await validate(token)).status).toBe(200);
    test.identity.expireTokens();
    expect((await validate(token)).status).toBe(400);
  });

  it("replaces the earlier link", async () => {
    await addAccount(test);
    await askAndFinish({ email });
    const earlier = lastToken("reset-password");
    await askAndFinish({ email });
    expect((await validate(earlier)).status).toBe(400);
    expect((await validate(lastToken("reset-password"))).status).toBe(200);
  });

  it("does not change the password or end the session", async () => {
    const user = await addAccount(test);
    await new DrizzleSessions(test.database).start(user.id, createSession());
    await askAndFinish({ email });
    expect(await test.database.select().from(users)).toEqual([user]);
    expect(await test.database.select().from(sessions)).toMatchObject([{ endedAt: null }]);
  });

  it("emails an unconfirmed user a new confirmation link, and changes nothing else", async () => {
    const user = await addAccount(test, { isConfirmed: false });
    const { token: earlier } = (await test.identity.createConfirmationToken(email))!;

    const response = await askAndFinish({ email });
    expect(response.status).toBe(202);
    expect(response.body).toEqual(accepted);
    expect(test.emails.sent).toHaveLength(1);
    expect(test.emails.sent[0]).toMatchObject({ to: email, subject: "Confirm your account" });
    expect(await test.database.select().from(users)).toEqual([user]);

    const confirm = (token: string) =>
      request(test.server).post("/api/v1/auth/confirm-account").send({ token });
    expect((await confirm(earlier)).status).toBe(400);
    expect((await confirm(lastToken("confirm-account"))).status).toBe(200);
  });

  it("gives an unknown email the same answer and sends nothing", async () => {
    await addAccount(test);
    const known = await askAndFinish({ email });
    test.emails.reset();
    const unknown = await askAndFinish({ email: "bia@example.com" });
    expect(unknown.status).toBe(known.status);
    expect(unknown.text).toBe(known.text);
    expect({ ...unknown.headers, date: "" }).toEqual({ ...known.headers, date: "" });
    expect(test.emails.sent).toEqual([]);
    expect(await test.database.select().from(attempts)).toHaveLength(2);
  });

  it("answers without waiting for a slow email provider", async () => {
    await addAccount(test);
    let isAccepted = false;
    const send = vi.spyOn(test.emails, "send").mockImplementationOnce(async () => {
      await vi.waitUntil(() => isAccepted, { timeout: 10_000 });
    });
    expect((await ask({ email })).status).toBe(202);
    await vi.waitFor(() => expect(send).toHaveBeenCalledTimes(1));
    isAccepted = true;
    await test.finishBackgroundTasks();
    send.mockRestore();
  });

  it("stops the fourth request for one email, with or without an account", async () => {
    await addAccount(test);
    for (const address of [email, "bia@example.com"]) {
      for (const ip of ["203.0.113.1", "203.0.113.2", "203.0.113.3"]) {
        // eslint-disable-next-line no-await-in-loop -- the order matters
        expect((await askAndFinish({ email: address }, ip)).status).toBe(202);
      }
      test.emails.reset();
      // eslint-disable-next-line no-await-in-loop -- the order matters
      const response = await askAndFinish({ email: address }, "203.0.113.4");
      expect(response.status).toBe(429);
      expect(response.body).toEqual({
        code: "too_many_attempts",
        message: "Too many attempts. Try again later.",
      });
      expect(test.emails.sent).toEqual([]);
    }
  });

  it("stops the eleventh request from one address, and allows new ones after an hour", async () => {
    await addAccount(test);
    await test.database.insert(attempts).values(
      Array.from({ length: 10 }, (_, index) => ({
        kind: "forgot_password" as const,
        email: `user${index}@example.com`,
        ipAddress: "203.0.113.1",
      })),
    );
    expect((await askAndFinish({ email })).status).toBe(429);
    expect(test.emails.sent).toEqual([]);
    expect((await askAndFinish({ email }, "203.0.113.2")).status).toBe(202);

    await test.database.update(attempts).set({ createdAt: new Date(Date.now() - 61 * 60_000) });
    expect((await askAndFinish({ email })).status).toBe(202);
  });

  it("logs an email that could not be sent, and does not count the attempt", async () => {
    await addAccount(test);
    test.emails.failNext();
    const response = await askAndFinish({ email });
    expect(response.status).toBe(202);
    expect(response.body).toEqual(accepted);
    expect(logged.join("\n")).toContain("Password reset email failed: EmailNotSentError");
    expect(await test.database.select().from(attempts)).toEqual([]);

    await askAndFinish({ email });
    expect(test.emails.sent).toHaveLength(1);
  });

  it("answers the same when accounts are unavailable, and does not count the attempt", async () => {
    await addAccount(test);
    test.identity.setDown(true);
    const response = await askAndFinish({ email });
    expect(response.status).toBe(202);
    expect(response.body).toEqual(accepted);
    expect(logged.join("\n")).toContain("Password reset email failed: AuthUnavailableError");
    expect(await test.database.select().from(attempts)).toEqual([]);
  });

  it("answers the same when the account cannot be looked up, and logs nothing sensitive", async () => {
    await addAccount(test);
    await askAndFinish({ email });
    const token = lastToken("reset-password");
    await test.database.execute(sql`alter table app.users rename to hidden`);
    const response = await askAndFinish({ email });
    await test.database.execute(sql`alter table app.hidden rename to users`);
    expect(response.status).toBe(202);
    expect(response.body).toEqual(accepted);

    const output = logged.join("\n");
    expect(output).toContain("Password reset email failed: Database query failed");
    for (const secret of [email, token]) {
      expect(output).not.toContain(secret);
    }
    expect(await test.database.select().from(attempts)).toHaveLength(1);
  });

  it.each([
    ["a missing email", {}],
    ["an empty email", { email: "" }],
    ["an invalid email", { email: "ana@" }],
    ["a value of the wrong type", { email: { $ne: "" } }],
  ])("rejects %s", async (_name, body) => {
    const response = await askAndFinish(body);
    expect(response.status).toBe(400);
    expect(response.body).toEqual({
      code: "validation_failed",
      message: expect.any(String),
      fields: { email: expect.any(String) },
    });
    expect(await test.database.select().from(attempts)).toEqual([]);
  });

  it("is refused from another site", async () => {
    await addAccount(test);
    const response = await ask({ email }).set("origin", "http://evil.test");
    expect(response.status).toBe(403);
    await test.finishBackgroundTasks();
    expect(test.emails.sent).toEqual([]);
  });
});
