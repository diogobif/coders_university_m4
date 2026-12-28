import { startTestApp } from "./test-app";

/**
 * Starts the API for the web app's browser tests, with an in-memory database and the fake email
 * provider. Run with Bun, which reads TypeScript directly.
 */
async function start(): Promise<void> {
  const test = await startTestApp({ environment: { WEB_URL: process.env.WEB_URL ?? "" } });

  // Lets the tests read the emails that the API "sent". This route exists only here.
  test.app.getHttpAdapter().get("/test/emails", (_request: unknown, response: unknown) => {
    (response as { json: (body: unknown) => void }).json(test.emails.sent);
  });

  await test.app.listen(Number(process.env.PORT), "127.0.0.1");
}

void start();
