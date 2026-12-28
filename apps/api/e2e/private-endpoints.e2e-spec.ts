import { Controller, Get, Module } from "@nestjs/common";
import { eq, sql } from "drizzle-orm";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { createSession, type NewSession } from "../src/modules/auth/domain/session";
import { DrizzleSessions } from "../src/modules/auth/infrastructure/drizzle-sessions";
import { sessions } from "../src/modules/shared/database/schema";
import { startTestApp, type TestApp } from "./support/test-app";
import { addUser } from "./support/users";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
const notSignedIn = { code: "not_signed_in", message: expect.any(String) };

@Controller("unmarked")
class UnmarkedController {
  @Get()
  show(): { secret: true } {
    return { secret: true };
  }
}

@Module({ controllers: [UnmarkedController] })
class UnmarkedModule {}

describe("private endpoints (e2e)", () => {
  let test: TestApp;

  beforeAll(async () => {
    test = await startTestApp({ extraModules: [UnmarkedModule] });
  });

  afterAll(async () => {
    await test.close();
  });

  beforeEach(async () => {
    await test.database.execute(sql`truncate app.users cascade`);
  });

  async function signedIn(createdAt = new Date()): Promise<NewSession> {
    const user = await addUser(test.database);
    const session = createSession(createdAt);
    await new DrizzleSessions(test.database).start(user.id, session);
    return session;
  }

  function get(path: string, cookie?: string) {
    const call = request(test.server).get(`/api/v1${path}`);
    return cookie === undefined ? call : call.set("cookie", cookie);
  }

  /** Sends an empty form. It is invalid, so 400 means that the request was let through. */
  function post(headers: Record<string, string>) {
    return request(test.server).post("/api/v1/auth/sign-up").set(headers).send({});
  }

  it("tells who is signed in, and nothing else", async () => {
    const { token } = await signedIn();
    const response = await get("/auth/session", `session=${token}`).expect(200);
    expect(response.body).toEqual({
      user: { firstName: "Ana", lastName: "Silva", email: "ana@example.com" },
    });
    expect(response.headers["cache-control"]).toBe("no-store");
    expect(response.headers["set-cookie"]).toBeUndefined();
  });

  it("refuses a missing or unknown cookie", async () => {
    await signedIn();
    for (const cookie of [undefined, "session=", "session=unknown"]) {
      // eslint-disable-next-line no-await-in-loop -- one connection
      const response = await get("/auth/session", cookie).expect(401);
      expect(response.body).toEqual(notSignedIn);
      expect(response.headers["cache-control"]).toBe("no-store");
    }
  });

  it("refuses an expired session", async () => {
    const { token } = await signedIn(new Date(Date.now() - 7 * DAY - 1000));
    expect((await get("/auth/session", `session=${token}`).expect(401)).body).toEqual(notSignedIn);
  });

  it("refuses a session that was replaced, and says so", async () => {
    const { token } = await signedIn();
    await test.database.update(sessions).set({ endedAt: new Date(), endReason: "replaced" });
    const response = await get("/auth/session", `session=${token}`).expect(401);
    expect(response.body).toEqual({ code: "session_replaced", message: expect.any(String) });
  });

  it("extends a session that is used, and sends the cookie again", async () => {
    const { token, tokenHash } = await signedIn(new Date(Date.now() - 2 * DAY));
    const response = await get("/auth/session", `session=${token}`).expect(200);

    const [session] = await test.database
      .select()
      .from(sessions)
      .where(eq(sessions.tokenHash, tokenHash));
    const remaining = session!.expiresAt.getTime() - Date.now();
    expect(remaining).toBeGreaterThan(7 * DAY - HOUR);
    expect(remaining).toBeLessThanOrEqual(7 * DAY);
    expect(response.headers["set-cookie"]).toEqual([
      `session=${token}; Path=/; Expires=${session!.expiresAt.toUTCString()}; HttpOnly; SameSite=Lax`,
    ]);

    const next = await get("/auth/session", `session=${token}`).expect(200);
    expect(next.headers["set-cookie"]).toBeUndefined();
  });

  it("makes an endpoint private unless it is marked as public", async () => {
    expect((await get("/unmarked").expect(401)).body).toEqual(notSignedIn);
    const { token } = await signedIn();
    await get("/unmarked", `session=${token}`).expect(200, { secret: true });
    await get("/health").expect(200);
  });

  describe("requests that change data", () => {
    it.each([
      ["the web app", { origin: "http://web.test" }],
      ["the web app, without an origin", { "sec-fetch-site": "same-origin" }],
      ["the user", { "sec-fetch-site": "none" }],
      ["a tool that is not a browser", {}],
    ])("are accepted from %s", async (_name, headers) => {
      expect((await post(headers)).status).toBe(400);
    });

    it.each([
      ["another site", { origin: "http://evil.test" }],
      ["another port", { origin: "http://web.test:8080" }],
      ["another protocol", { origin: "https://web.test" }],
      ["a hidden origin", { origin: "null" }],
      [
        "another site that claims to be the same",
        {
          origin: "http://evil.test",
          "sec-fetch-site": "same-origin",
        },
      ],
      ["another site, without an origin", { "sec-fetch-site": "cross-site" }],
      ["a sibling subdomain, without an origin", { "sec-fetch-site": "same-site" }],
    ])("are refused from %s", async (_name, headers) => {
      const response = await post(headers).expect(403);
      expect(response.body).toEqual({ code: "origin_not_allowed", message: expect.any(String) });
      expect(response.headers["cache-control"]).toBe("no-store");
    });

    it("does not limit where reading comes from", async () => {
      const response = await get("/health").set("origin", "http://evil.test");
      expect(response.status).toBe(200);
    });
  });
});
