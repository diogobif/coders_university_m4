import { Logger } from "@nestjs/common";
import { describe, expect, it, vi } from "vitest";
import { BackgroundTasks } from "../../shared/background/background-tasks";
import type { Database } from "../../shared/database/database";
import { AuthUnavailableError } from "../../shared/http/auth-unavailable.error";
import { createIdentityProvider } from "./create-identity-provider";
import { FakeIdentityProvider } from "./fake-identity-provider";

const settings = {
  provider: "supabase",
  url: "https://project.test",
  secretKey: "secret-key",
} as const;
const email = "ana@example.com";
const password = "correct horse 1";
const token = "a".repeat(56);
const signedIn = { access_token: "access", refresh_token: "refresh", user: { id: "ana-id" } };

/** The answers of Supabase Auth v2.200.0. */
const refusal = (status: number, error_code: string) =>
  Response.json({ code: status, error_code, msg: `About ${email}` }, { status });

/** Answers each request in order, and keeps what was asked. */
function supabaseThatAnswers(...answers: Response[]) {
  const request = vi.fn<typeof fetch>(async () => answers.shift()!);
  const background = new BackgroundTasks(new Logger());
  const identity = createIdentityProvider(settings, {} as Database, background, request);
  const asked = () =>
    request.mock.calls.map(([url, init]) => ({
      call: `${init?.method} ${String(url).replace("https://project.test/auth/v1", "")}`,
      key: new Headers(init?.headers).get("apikey"),
      authorization: new Headers(init?.headers).get("authorization"),
      body: init?.body === undefined ? undefined : (JSON.parse(String(init.body)) as unknown),
    }));
  return { identity, asked, background };
}

describe("Supabase Auth", () => {
  it("creates an unconfirmed account", async () => {
    const { identity, asked } = supabaseThatAnswers(Response.json({ id: "ana-id" }));
    expect(await identity.createAccount(email, password)).toBe("ana-id");
    expect(asked()).toEqual([
      {
        call: "POST /admin/users",
        key: "secret-key",
        authorization: null,
        body: { email, password },
      },
    ]);
  });

  it("does not create a second account for an email", async () => {
    const { identity } = supabaseThatAnswers(refusal(422, "email_exists"));
    expect(await identity.createAccount(email, password)).toBeUndefined();
  });

  it("creates a confirmation link, but not for a confirmed account", async () => {
    const { identity, asked } = supabaseThatAnswers(
      Response.json({ id: "ana-id", hashed_token: token }),
      refusal(422, "email_exists"),
    );
    expect(await identity.createConfirmationToken(email)).toEqual({ userId: "ana-id", token });
    expect(await identity.createConfirmationToken(email)).toBeUndefined();
    expect(asked()[0]).toMatchObject({
      call: "POST /admin/generate_link",
      body: { type: "signup", email, password: expect.any(String) },
    });
  });

  it("creates a reset link, but not for an unknown email", async () => {
    const { identity, asked } = supabaseThatAnswers(
      Response.json({ id: "ana-id", hashed_token: token }),
      refusal(404, "user_not_found"),
    );
    expect(await identity.createResetToken(email)).toBe(token);
    expect(await identity.createResetToken(email)).toBeUndefined();
    expect(asked()[0]!.body).toEqual({ type: "recovery", email });
  });

  it("changes a password", async () => {
    const { identity, asked } = supabaseThatAnswers(Response.json({ id: "ana-id" }));
    await identity.setPassword("ana-id", password);
    expect(asked()).toMatchObject([{ call: "PUT /admin/users/ana-id", body: { password } }]);
  });

  it.each([
    ["signup", "useConfirmationToken"],
    ["recovery", "useResetToken"],
  ] as const)("uses up a %s token, and ends the session of Supabase", async (type, method) => {
    const { identity, asked, background } = supabaseThatAnswers(
      Response.json(signedIn),
      new Response(null, { status: 204 }),
    );
    expect(await identity[method](token)).toBe("ana-id");
    await background.finish();
    expect(asked()).toMatchObject([
      { call: "POST /verify", body: { type, token_hash: token } },
      { call: "POST /logout?scope=local", authorization: "Bearer access" },
    ]);
  });

  it("refuses a token that is used, expired, wrong, or empty", async () => {
    const { identity, asked } = supabaseThatAnswers(
      refusal(403, "otp_expired"),
      refusal(400, "validation_failed"),
    );
    expect(await identity.useConfirmationToken(token)).toBeUndefined();
    expect(await identity.useResetToken("?")).toBeUndefined();
    expect(await identity.useResetToken("")).toBeUndefined();
    expect(asked()).toHaveLength(2);
  });

  it("checks a password, and ends the session of Supabase", async () => {
    const { identity, asked, background } = supabaseThatAnswers(
      Response.json(signedIn),
      new Response(null, { status: 204 }),
      refusal(400, "invalid_credentials"),
      refusal(400, "email_not_confirmed"),
    );
    expect(await identity.checkPassword(email, password)).toBe("correct");
    await background.finish();
    expect(await identity.checkPassword(email, password)).toBe("wrong");
    expect(await identity.checkPassword(email, password)).toBe("not_confirmed");
    expect(asked()).toMatchObject([
      { call: "POST /token?grant_type=password", body: { email, password } },
      { call: "POST /logout?scope=local", authorization: "Bearer access" },
      {},
      {},
    ]);
  });

  it.each([
    ["a limit", () => refusal(429, "over_request_rate_limit"), "429"],
    ["a refused key", () => new Response(`secret-key ${email}`, { status: 401 }), "401"],
    ["a failure", () => refusal(500, "unexpected_failure"), "unexpected_failure"],
    ["an answer it does not understand", () => Response.json({ hello: email }), "unexpected"],
  ])("reports %s without anything sensitive", async (_name, answer, reason) => {
    const calls = [
      supabaseThatAnswers(answer()).identity.createAccount(email, password),
      supabaseThatAnswers(answer()).identity.checkPassword(email, password),
      supabaseThatAnswers(answer()).identity.useResetToken(token),
      supabaseThatAnswers(answer()).identity.createResetToken(email),
    ];
    const errors = await Promise.all(calls.map((call) => call.catch((error: unknown) => error)));
    for (const error of errors) {
      expect(error).toBeInstanceOf(AuthUnavailableError);
      expect(String(error)).toContain(reason);
      expect(String(error)).not.toMatch(/secret-key|example|correct horse|aaaa/);
    }
  });

  it("stops waiting when Supabase does not answer", async () => {
    const request = vi.fn<typeof fetch>(
      (_url, init) =>
        new Promise((_resolve, reject) => {
          init?.signal?.addEventListener("abort", () => reject(new Error(`timeout ${email}`)));
        }),
    );
    const background = new BackgroundTasks(new Logger());
    const identity = createIdentityProvider(settings, {} as Database, background, request, 20);
    const error = await identity.setPassword("ana-id", password).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(AuthUnavailableError);
    expect(String(error)).not.toContain(email);
  });
});

function fake() {
  const background = new BackgroundTasks(new Logger());
  return createIdentityProvider(
    { provider: "fake" },
    {} as Database,
    background,
  ) as FakeIdentityProvider;
}

describe("the fake identity provider", () => {
  it("behaves like Supabase for a new account", async () => {
    const identity = fake();
    const id = await identity.createAccount(email, password);
    expect(await identity.createAccount(email, "another 2")).toBeUndefined();
    expect(await identity.checkPassword(email, password)).toBe("not_confirmed");
    expect(await identity.checkPassword(email, "another 2")).toBe("wrong");

    const earlier = await identity.createConfirmationToken(email);
    const latest = await identity.createConfirmationToken(email);
    expect(latest?.userId).toBe(id);
    expect(await identity.useConfirmationToken(earlier!.token)).toBeUndefined();
    expect(await identity.useResetToken(latest!.token)).toBeUndefined();
    expect(await identity.useConfirmationToken(latest!.token)).toBe(id);
    expect(await identity.useConfirmationToken(latest!.token)).toBeUndefined();
    expect(await identity.checkPassword(email, password)).toBe("correct");
    expect(await identity.createConfirmationToken(email)).toBeUndefined();
  });

  it("behaves like Supabase for a reset", async () => {
    const identity = fake();
    expect(await identity.createResetToken(email)).toBeUndefined();
    const id = identity.add({ email, password });
    const link = await identity.createResetToken(email);
    expect(await identity.isResetTokenUsable(link!, new Date())).toBe(true);
    expect(await identity.useConfirmationToken(link!)).toBeUndefined();
    expect(await identity.useResetToken(link!)).toBe(id);
    expect(await identity.isResetTokenUsable(link!, new Date())).toBe(false);

    const stopped = await identity.createResetToken(email);
    await identity.setPassword(id, "another 2");
    expect(await identity.useResetToken(stopped!)).toBeUndefined();

    const expired = await identity.createResetToken(email);
    identity.expireTokens();
    expect(await identity.isResetTokenUsable(expired!, new Date())).toBe(false);
    expect(await identity.useResetToken(expired!)).toBeUndefined();
  });

  it("can be unavailable", async () => {
    const identity = fake();
    identity.setDown(true);
    await expect(identity.checkPassword(email, password)).rejects.toBeInstanceOf(
      AuthUnavailableError,
    );
  });
});
