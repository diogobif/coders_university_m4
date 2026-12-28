import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    include: ["e2e/**/*.e2e-spec.ts"],
    environment: "node",
    // Starting an in-memory Postgres and hashing passwords are slow on a busy machine.
    hookTimeout: 60_000,
    testTimeout: 30_000,
  },
});
