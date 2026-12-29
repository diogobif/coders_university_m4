import { type APIRequestContext, expect, type Page, type TestInfo } from "@playwright/test";

const apiUrl = "http://127.0.0.1:4174";

export const password = "correct horse 1";

/** Finds the first link to a page that the API "sent" to this address. */
async function linkPath(request: APIRequestContext, email: string, page: string) {
  const response = await request.get(`${apiUrl}/test/emails`);
  const emails = (await response.json()) as { to: string; text: string }[];
  return emails
    .filter(({ to }) => to === email)
    .map(({ text }) => new RegExp(`/auth/${page}\\?token=[0-9a-f]{56}`).exec(text)?.[0])
    .find((path) => path !== undefined);
}

export async function confirmationPath(request: APIRequestContext, email: string) {
  const path = await linkPath(request, email, "confirm-account");
  expect(path).toBeDefined();
  return path!;
}

/** Waits for the link, because the API sends this email after it answers. */
export async function resetPath(request: APIRequestContext, email: string) {
  let path: string | undefined;
  await expect
    .poll(async () => (path = await linkPath(request, email, "reset-password")))
    .toBeDefined();
  return path!;
}

/** Asks for a reset link without the browser, from its own IP address. */
export async function requestReset(request: APIRequestContext, email: string, ipAddress: string) {
  const response = await request.post(`${apiUrl}/api/v1/auth/forgot-password`, {
    headers: { "x-forwarded-for": ipAddress },
    data: { email },
  });
  expect(response.status()).toBe(202);
  return resetPath(request, email);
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
