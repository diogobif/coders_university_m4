import { describe, expect, it } from "vitest";
import { loadConfig } from "./config";

const development = {
  APP_ENV: "development",
  WEB_URL: "http://localhost:5173/",
  DATABASE_URL: "postgresql://postgres:postgres@127.0.0.1:54322/postgres",
  EMAIL_FROM: "no-reply@example.com",
  MAILTRAP_API_TOKEN: "token",
  MAILTRAP_INBOX_ID: "123",
  SUPABASE_URL: "http://127.0.0.1:54321/",
  SUPABASE_SECRET_KEY: "key",
};

describe("loadConfig", () => {
  it("reads a complete environment and applies the defaults", () => {
    expect(loadConfig(development)).toMatchObject({
      appEnv: "development",
      port: 4000,
      webUrl: "http://localhost:5173",
      trustProxyHops: 0,
      supabase: { provider: "supabase", url: "http://127.0.0.1:54321", secretKey: "key" },
    });
  });

  it.each([
    "APP_ENV",
    "WEB_URL",
    "DATABASE_URL",
    "EMAIL_FROM",
    "MAILTRAP_API_TOKEN",
    "SUPABASE_URL",
    "SUPABASE_SECRET_KEY",
  ])("names %s when it is missing", (name) => {
    expect(() => loadConfig({ ...development, [name]: undefined })).toThrow(name);
  });

  it("needs the Supabase settings in production too", () => {
    const production = { ...development, APP_ENV: "production", RESEND_API_KEY: "key" };
    expect(loadConfig(production).supabase.provider).toBe("supabase");
    expect(() => loadConfig({ ...production, SUPABASE_SECRET_KEY: "" })).toThrow(
      "SUPABASE_SECRET_KEY",
    );
  });

  it("treats an empty value as missing", () => {
    expect(() => loadConfig({ ...development, MAILTRAP_INBOX_ID: "" })).toThrow(
      "MAILTRAP_INBOX_ID",
    );
  });

  it("requires the Resend key only in production", () => {
    expect(() => loadConfig({ ...development, APP_ENV: "production" })).toThrow("RESEND_API_KEY");
  });

  it("does not repeat an invalid value in the error", () => {
    expect(() => loadConfig({ ...development, DATABASE_URL: "secret-value" })).toThrow(
      expect.objectContaining({ message: expect.not.stringContaining("secret-value") }),
    );
  });
});
