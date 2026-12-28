import { type APIRequestContext, expect } from "@playwright/test";

const apiUrl = "http://127.0.0.1:4174";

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
  const password = "correct horse 1";
  const response = await request.post(`${apiUrl}/api/v1/auth/sign-up`, {
    headers: { "x-forwarded-for": ipAddress },
    data: { firstName, lastName: "Silva", email, password, repeatPassword: password },
  });
  expect(response.status()).toBe(202);
  return confirmationPath(request, email);
}
