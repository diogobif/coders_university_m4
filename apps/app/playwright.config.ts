import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const apiUrl = "http://127.0.0.1:4174";
const webUrl = "http://127.0.0.1:5174";

export default defineConfig({
  testDir: "./e2e",
  fullyParallel: true,
  reporter: "list",
  use: {
    baseURL: webUrl,
    trace: "on-first-retry",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  webServer: [
    {
      // The real API with an in-memory database. It always starts empty.
      command: "bun e2e/support/browser-test-server.ts",
      url: `${apiUrl}/api/v1/health`,
      reuseExistingServer: false,
      cwd: path.resolve(import.meta.dirname, "../api"),
      // The API refuses browsers at any other address.
      env: { PORT: "4174", WEB_URL: webUrl },
    },
    {
      command: "bunx vite --port 5174 --strictPort --host 127.0.0.1",
      url: webUrl,
      reuseExistingServer: false,
      cwd: import.meta.dirname,
      env: { API_PROXY_TARGET: apiUrl },
    },
  ],
});
