import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { startTestApp, type TestApp } from "./support/test-app";

describe("API routes (e2e)", () => {
  let test: TestApp;

  beforeAll(async () => {
    test = await startTestApp();
  });

  afterAll(async () => {
    await test.close();
  });

  it("reports that the API is running", async () => {
    const response = await request(test.server).get("/api/v1/health").expect(200);
    expect(response.body).toEqual({ status: "ok" });
  });

  it.each(["/", "/health"])("does not serve %s outside /api/v1", async (path) => {
    const response = await request(test.server).get(path);
    expect(response.status).toBe(404);
  });

  it("answers an unknown endpoint with the shared error shape", async () => {
    const response = await request(test.server).get("/api/v1/unknown").expect(404);
    expect(response.body).toEqual({ code: "not_found", message: "Not found." });
  });
});
