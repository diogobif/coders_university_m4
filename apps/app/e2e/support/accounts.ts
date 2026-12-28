import { type APIRequestContext, expect, type Page, type TestInfo } from "@playwright/test";

const apiUrl = "http://127.0.0.1:4174";

export const password = "correct horse 1";

/** The path of the first confirmation link that the API "sent" to this address. */
export async function confirmationPath(request: APIRequestContext, email: string) {
  const response = await request.get(`${apiUrl}/test/emails`);
  const emails = (await response.json()) as { to: string; text: string }[];
  const text = emails.find(({ to }) => to === email)?.text ?? "";
  const path = /\/auth\/confirm-account\?token=[\w-]{43}/.exec(text)?.[0];
  expect(path).toBeDefined();
  return path!;
}

/** Signs up without the browser, from its own IP address, so that tests do not share a limit. */
export async function signUpDirectly(
  request: APIRequestContext,
  email: string,
  ipAddress: string,
  firstName = "Ana",
) {
  const response = await request.post(`${apiUrl}/api/v1/auth/sign-up`, {
    headers: { "x-forwarded-for": ipAddress },
    data: { firstName, lastName: "Silva", email, password, repeatPassword: password },
  });
  expect(response.status()).toBe(202);
  return confirmationPath(request, email);
}

/** Adds a confirmed account without the browser, which gets no session from it. */
export async function createAccount(request: APIRequestContext, email: string, ipAddress: string) {
  const path = await signUpDirectly(request, email, ipAddress);
  const token = new URL(path, apiUrl).searchParams.get("token");
  const response = await request.post(`${apiUrl}/api/v1/auth/confirm-account`, { data: { token } });
  expect(response.status()).toBe(200);
}

export async function signIn(page: Page, email: string, typedPassword = password) {
  await page.goto("/auth/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(typedPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
}

/** Checks that nothing scrolls sideways, and takes a screenshot at each width. */
export async function expectToFit(page: Page, testInfo: TestInfo, name: string) {
  for (const width of [320, 768, 1440]) {
    // eslint-disable-next-line no-await-in-loop -- one browser window
    await page.setViewportSize({ width, height: 900 });
    // eslint-disable-next-line no-await-in-loop -- one browser window
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow, `${name} at ${width}px`).toBe(0);
    // eslint-disable-next-line no-await-in-loop -- one browser window
    await page.screenshot({ path: testInfo.outputPath(`${name}-${width}.png`) });
  }
}
