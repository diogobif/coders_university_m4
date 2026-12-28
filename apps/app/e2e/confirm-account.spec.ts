import { expect, type Page, test } from "@playwright/test";
import { confirmationPath, signUpDirectly } from "./support/accounts";

const confirmButton = (page: Page) => page.getByRole("button", { name: "Confirm my account" });

test("a visitor signs up, confirms the account, and stays signed in", async ({ page, request }) => {
  await page.goto("/auth/sign-up");
  await page.getByLabel("First name").fill("Ana");
  await page.getByLabel("Last name").fill("Silva");
  await page.getByLabel("Email").fill("confirm@example.com");
  await page.getByLabel("Password", { exact: true }).fill("correct horse 1");
  await page.getByLabel("Repeat password").fill("correct horse 1");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();

  const link = await confirmationPath(request, "confirm@example.com");
  await page.goto(link);
  await expect(confirmButton(page)).toBeVisible();
  await expect(page).toHaveURL("/auth/confirm-account");
  expect(await page.context().cookies()).toEqual([]);

  await confirmButton(page).click();
  const welcome = page.getByRole("heading", { level: 1, name: "Welcome, Ana" });
  await expect(welcome).toBeFocused();
  await expect(page).toHaveURL("/app");
  await expect(page).toHaveTitle("Home");

  const [cookie] = await page.context().cookies();
  expect(cookie).toMatchObject({ name: "session", httpOnly: true, sameSite: "Lax", path: "/" });
  // A cookie with an expiry survives closing the browser.
  const days = (cookie!.expires - Date.now() / 1000) / (24 * 60 * 60);
  expect(days).toBeGreaterThan(6.9);
  expect(days).toBeLessThanOrEqual(7);
  const stored = await page.evaluate(() => localStorage.length + sessionStorage.length);
  expect(stored).toBe(0);

  await page.reload();
  await expect(welcome).toBeVisible();
  await page.goto("/auth/sign-up");
  await expect(page).toHaveURL("/app");

  await page.goto(link);
  await confirmButton(page).click();
  await expect(page.getByRole("heading", { name: "This link doesn’t work" })).toBeFocused();
  await page.goto("/app");
  await expect(welcome).toBeVisible();
});

test("the account can be confirmed with only the keyboard", async ({ page, request }) => {
  await page.goto(await signUpDirectly(request, "keyboard-confirm@example.com", "203.0.113.11"));
  await expect(confirmButton(page)).toBeVisible();
  await page.keyboard.press("Tab");
  await expect(page.getByRole("link", { name: "Skip to main content" })).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(confirmButton(page)).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Welcome, Ana" })).toBeFocused();
});

test("a visitor cannot open private pages", async ({ page }) => {
  await page.goto("/app");
  await expect(page).toHaveURL("/auth/sign-up");
  await page.goto("/app/anything");
  await expect(page).toHaveURL("/auth/sign-up");
});

test("the pages fit mobile, tablet, and desktop screens", async ({ page, request }, testInfo) => {
  const longName = "Maximiliana".repeat(9);
  const link = await signUpDirectly(request, "widths@example.com", "203.0.113.12", longName);

  async function expectToFit(name: string) {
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

  await page.goto("/auth/confirm-account");
  await expect(page.getByRole("heading", { name: "This link doesn’t work" })).toBeVisible();
  await expectToFit("rejected");
  await page.goto(link);
  await expect(confirmButton(page)).toBeVisible();
  await expectToFit("confirm");
  await confirmButton(page).click();
  await expect(page.getByRole("heading", { name: `Welcome, ${longName}` })).toBeVisible();
  await expectToFit("home");
});
