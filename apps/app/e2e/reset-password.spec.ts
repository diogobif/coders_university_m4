import { expect, type Page, test } from "@playwright/test";
import {
  createAccount,
  expectToFit,
  password,
  requestReset,
  resetPath,
  signIn,
} from "./support/accounts";

const newPassword = "another secret 2";
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const notice = "Your password was changed. Sign in with the new one.";

test("a user resets a forgotten password from the email link", async ({
  browser,
  page,
  request,
}) => {
  await createAccount(request, "forgot@example.com", "203.0.113.31");
  // Another device where the user is still signed in.
  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await signIn(other, "forgot@example.com");
  await expect(heading(other, "Welcome, Ana")).toBeVisible();

  await page.goto("/auth/sign-in");
  await page.getByRole("link", { name: "Forgot my password" }).click();
  await expect(heading(page, "Forgot your password?")).toBeFocused();
  await expect(page).toHaveTitle("Forgot your password?");
  await page.getByLabel("Email").fill("forgot@example.com");
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(heading(page, "Check your email")).toBeFocused();

  const link = await resetPath(request, "forgot@example.com");
  await page.goto(link);
  await expect(heading(page, "Set a new password")).toBeFocused();
  await expect(page).toHaveURL("/auth/reset-password");
  await expect(page).toHaveTitle("Set a new password");
  const stored = await page.evaluate(() => localStorage.length + sessionStorage.length);
  expect(stored).toBe(0);

  // After an error, the user can correct the form without a new link.
  await page.getByLabel("New password").fill("short");
  await page.getByLabel("Repeat password").fill("different");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Use at least 8 characters.")).toBeVisible();
  await expect(page.getByText("The passwords don’t match.")).toBeVisible();
  await page.getByLabel("New password").fill(newPassword);
  await page.getByLabel("Repeat password").fill(newPassword);
  await page.getByRole("button", { name: "Change password" }).click();

  await expect(page.getByRole("status")).toHaveText(notice);
  await expect(page).toHaveURL("/auth/sign-in");
  await other.reload();
  await expect(other).toHaveURL("/auth/sign-in");
  await otherContext.close();

  await page.getByLabel("Email").fill("forgot@example.com");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByRole("alert")).toHaveText("The email or password is incorrect.");
  await page.getByLabel("Password").fill(newPassword);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(heading(page, "Welcome, Ana")).toBeVisible();

  // The used link is rejected, also for a signed-in user, who stays signed in.
  await page.goto(link);
  await expect(heading(page, "This link doesn’t work")).toBeFocused();
  await page.goto("/app");
  await expect(heading(page, "Welcome, Ana")).toBeVisible();
});

test("an unknown email gets the same next step", async ({ page }) => {
  await page.goto("/auth/forgot-password");
  await page.getByLabel("Email").fill("nobody@example.com");
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(heading(page, "Check your email")).toBeFocused();
  await expect(
    page.getByText("If nobody@example.com has an account, we sent it an email."),
  ).toBeVisible();
});

test("a password is reset with only the keyboard", async ({ page, request }) => {
  await createAccount(request, "keyboard-reset@example.com", "203.0.113.32");
  await page.goto("/auth/forgot-password");
  await expect(heading(page, "Forgot your password?")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Email")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await expect(page.getByLabel("Email")).toBeFocused();
  await page.keyboard.type("keyboard-reset@example.com");
  await page.keyboard.press("Enter");
  await expect(heading(page, "Check your email")).toBeFocused();

  await page.goto(await resetPath(request, "keyboard-reset@example.com"));
  await expect(heading(page, "Set a new password")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("New password")).toBeFocused();
  await page.keyboard.type(newPassword);
  await page.keyboard.press("Tab");
  await page.keyboard.type(newPassword);
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Change password" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(heading(page, "Sign in")).toBeFocused();
  await expect(page.getByRole("status")).toHaveText(notice);
});

test("the pages fit mobile, tablet, and desktop screens", async ({ page, request }, testInfo) => {
  const longEmail = `${"long".repeat(15)}@${"example".repeat(8)}.com`;
  await page.goto("/auth/forgot-password");
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await expectToFit(page, testInfo, "request");
  await page.getByLabel("Email").fill(longEmail);
  await page.getByRole("button", { name: "Email me a link" }).click();
  await expect(heading(page, "Check your email")).toBeVisible();
  await expectToFit(page, testInfo, "sent");

  await page.goto("/auth/reset-password");
  await expect(heading(page, "This link doesn’t work")).toBeVisible();
  await expectToFit(page, testInfo, "rejected");

  await createAccount(request, "reset-widths@example.com", "203.0.113.33");
  await page.goto(await requestReset(request, "reset-widths@example.com", "203.0.113.33"));
  await expect(heading(page, "Set a new password")).toBeVisible();
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("Repeat the password.")).toBeVisible();
  await expectToFit(page, testInfo, "form");
  await page.getByLabel("New password").fill(newPassword);
  await page.getByLabel("Repeat password").fill(newPassword);
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByRole("status")).toHaveText(notice);
  await expectToFit(page, testInfo, "changed");
});
