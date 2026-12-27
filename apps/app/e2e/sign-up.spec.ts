import { expect, type Page, test } from "@playwright/test";

const emailsUrl = "http://127.0.0.1:4174/test/emails";

async function signUp(page: Page, email: string) {
  await page.goto("/auth/sign-up");
  await page.getByLabel("First name").fill("Ana");
  await page.getByLabel("Last name").fill("Silva");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password", { exact: true }).fill("correct horse 1");
  await page.getByLabel("Repeat password").fill("correct horse 1");
  await page.getByRole("button", { name: "Create account" }).click();
}

test("the bare address leads to the sign-up page", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/auth/sign-up");
  await expect(page).toHaveTitle("Create your account");
});

test("a visitor signs up and gets a confirmation link", async ({ page, request }) => {
  await signUp(page, "visitor@example.com");

  await expect(page.getByRole("heading", { level: 1, name: "Check your email" })).toBeFocused();
  await expect(page.getByText("visitor@example.com")).toBeVisible();
  await expect(page).toHaveTitle("Check your email");
  expect(await page.context().cookies()).toEqual([]);

  const response = await request.get(emailsUrl);
  const emails = (await response.json()) as { to: string; subject: string; text: string }[];
  const email = emails.find(({ to }) => to === "visitor@example.com");
  expect(email?.subject).toBe("Confirm your account");
  expect(email?.text).toMatch(/\/auth\/confirm-account\?token=[\w-]{43}/);
});

test("the form works with only the keyboard and moves to the first error", async ({ page }) => {
  await page.goto("/auth/sign-up");
  await page.getByLabel("First name").focus();
  await page.keyboard.type("Ana");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.type("keyboard@example.com");
  await page.keyboard.press("Enter");

  await expect(page.getByText("Enter your last name.")).toBeVisible();
  await expect(page.getByLabel("Last name")).toBeFocused();
  await page.keyboard.type("Silva");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Tab");
  await page.keyboard.type("correct horse 1");
  await page.keyboard.press("Tab");
  await page.keyboard.type("correct horse 1");
  await page.keyboard.press("Tab");
  await expect(page.getByRole("button", { name: "Create account" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByRole("heading", { name: "Check your email" })).toBeVisible();
});

test("the fourth sign-up for one email is stopped", async ({ page }) => {
  const nextStep = page.getByRole("heading", { name: "Check your email" });
  await signUp(page, "repeated@example.com");
  await expect(nextStep).toBeVisible();
  await signUp(page, "repeated@example.com");
  await expect(nextStep).toBeVisible();
  await signUp(page, "repeated@example.com");
  await expect(nextStep).toBeVisible();
  await signUp(page, "repeated@example.com");

  await expect(page.getByRole("alert")).toHaveText("Too many attempts. Try again later.");
  await expect(page.getByLabel("Email")).toHaveValue("repeated@example.com");
});

test("an unknown address shows a way back", async ({ page }) => {
  await page.goto("/auth/confirm-account?token=abc");
  await expect(page.getByRole("heading", { level: 1, name: "Page not found" })).toBeVisible();
  await page.getByRole("link", { name: "Create an account" }).click();
  await expect(page).toHaveURL("/auth/sign-up");
});

for (const { device, width } of [
  { device: "mobile", width: 320 },
  { device: "tablet", width: 768 },
  { device: "desktop", width: 1440 },
]) {
  test(`the page fits a ${device} screen`, async ({ page }, testInfo) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto("/auth/sign-up");
    await page.getByRole("button", { name: "Create account" }).click();
    await expect(page.getByText("Enter your first name.")).toBeVisible();
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    await page.screenshot({ path: testInfo.outputPath(`${device}.png`) });
  });
}
