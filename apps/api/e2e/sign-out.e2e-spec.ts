import { hash } from "bcrypt";
import { eq, sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { sessions } from "../src/modules/shared/database/schema";
import { startTestApp, type TestApp } from "./support/test-app";
import { addUser } from "./support/users";

const password = "correct horse 1";
const cleared = "session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Lax";
const replaced = {
  code: "session_replaced",
  message: "You were signed out because your account was used on another device.",
};
const notSignedIn = { code: "not_signed_in", message: "You’re not signed in." };

type Browser = ReturnType<typeof request.agent>;

const check = (browser: Browser) => browser.get("/api/v1/auth/session");
const signOut = (browser: Browser) => browser.post("/api/v1/auth/sign-out");

describe("ending sessions (e2e)", () => {
  let test: TestApp;
  let anaId: string;

  beforeAll(async () => {
    test = await startTestApp();
  });

  afterAll(async () => {
    await test.close();
  });

  beforeEach(async () => {
    await test.database.execute(sql`truncate app.users, app.attempts cascade`);
    const passwordHash = await hash(password, 4);
    anaId = (await addUser(test.database, { passwordHash })).id;
    await addUser(test.database, { passwordHash, email: "bia@example.com" });
  });

  /** A browser with its own cookies, signed in as this user. */
  async function signedInBrowser(email = "ana@example.com"): Promise<Browser> {
    const browser = request.agent(test.server);
    await browser.post("/api/v1/auth/sign-in").send({ email, password }).expect(200);
    return browser;
  }

  const sessionsOfAna = () =>
    test.database.select().from(sessions).where(eq(sessions.userId, anaId));

  it("signs the first device out when the user signs in on a second", async () => {
    const first = await signedInBrowser();
    const other = await signedInBrowser("bia@example.com");
    const second = await signedInBrowser();

    const response = await check(first).expect(401);
    expect(response.body).toEqual(replaced);
    expect(response.headers["set-cookie"]).toEqual([cleared]);
    // The cookie is gone, so the reason is given once.
    const next = await check(first).expect(401);
    expect(next.body).toEqual(notSignedIn);
    expect(next.headers["set-cookie"]).toBeUndefined();

    await check(second).expect(200);
    await check(other).expect(200);
  });

  it("does not renew a replaced session", async () => {
    const first = await signedInBrowser();
    await test.database.update(sessions).set({ expiresAt: new Date(Date.now() + 60 * 60_000) });
    await signedInBrowser();
    const before = (await sessionsOfAna()).find(({ endedAt }) => endedAt !== null);
    await check(first).expect(401);
    const after = (await sessionsOfAna()).find(({ endedAt }) => endedAt !== null);
    expect(before).toBeDefined();
    expect(after).toEqual(before);
  });

  it("signs out: ends the session and clears the cookie", async () => {
    const response = await request(test.server)
      .post("/api/v1/auth/sign-in")
      .send({ email: "ana@example.com", password });
    const cookie = String(response.headers["set-cookie"]).split(";")[0]!;

    const signedOut = await request(test.server)
      .post("/api/v1/auth/sign-out")
      .set("cookie", cookie)
      .expect(204);
    expect(signedOut.text).toBe("");
    expect(signedOut.headers["set-cookie"]).toEqual([cleared]);
    expect(await sessionsOfAna()).toMatchObject([
      { endReason: "signed_out", endedAt: expect.any(Date) },
    ]);

    const old = await request(test.server)
      .get("/api/v1/auth/session")
      .set("cookie", cookie)
      .expect(401);
    expect(old.body).toEqual(notSignedIn);
    expect(old.headers["set-cookie"]).toEqual([cleared]);
  });

  it("signs out without an error when the session has expired", async () => {
    const browser = await signedInBrowser();
    await test.database.update(sessions).set({ expiresAt: new Date(Date.now() - 1000) });
    const response = await signOut(browser).expect(204);
    expect(response.headers["set-cookie"]).toEqual([cleared]);
  });

  it("signs out without an error when there is no session", async () => {
    const response = await request(test.server).post("/api/v1/auth/sign-out");
    expect(response.status).toBe(204);
  });

  it("keeps the reason of a session that was already replaced", async () => {
    const first = await signedInBrowser();
    const second = await signedInBrowser();
    await signOut(first).expect(204);
    expect((await sessionsOfAna()).map(({ endReason }) => endReason).toSorted()).toEqual([
      null,
      "replaced",
    ]);
    await check(second).expect(200);
  });

  it("is refused from another site", async () => {
    const browser = await signedInBrowser();
    const response = await signOut(browser).set("origin", "http://evil.test");
    expect(response.status).toBe(403);
    await check(browser).expect(200);
  });
});
