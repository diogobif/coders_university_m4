import { expect, type Page, test } from "@playwright/test";
import { createAccount, expectToFit, password, signIn } from "./support/accounts";

// Failed sign-ins in the browser share the limit of 20 per IP address. These tests make 6.
const heading = (page: Page, name: string) => page.getByRole("heading", { level: 1, name });
const notice = "You were signed out because someone signed in to your account on another device";

test("only the latest of two devices stays signed in", async ({ browser, page, request }) => {
  await createAccount(request, "devices@example.com", "203.0.113.21");
  await signIn(page, "devices@example.com");
  await expect(heading(page, "Welcome, Ana")).toBeFocused();
  await expect(page).toHaveURL("/app");

  const otherContext = await browser.newContext();
  const other = await otherContext.newPage();
  await signIn(other, "devices@example.com");
  await expect(heading(other, "Welcome, Ana")).toBeVisible();

  await page.reload();
  await expect(page.getByRole("alert")).toContainText(notice);
  await expect(page).toHaveURL("/auth/sign-in");
  expect(await page.context().cookies()).toEqual([]);

  // The explanation appears once.
  await page.reload();
  await expect(heading(page, "Sign in")).toBeVisible();
  await expect(page.getByRole("alert")).toHaveCount(0);

  // The first device can sign in again, which signs the other one out when it is used.
  await signIn(page, "devices@example.com");
  await expect(heading(page, "Welcome, Ana")).toBeVisible();
  await other.evaluate(() => window.dispatchEvent(new Event("focus")));
  await expect(other.getByRole("alert")).toContainText(notice);
  await otherContext.close();
});

test("a user signs in from the page that explains the sign-out", async ({ page, request }) => {
  await createAccount(request, "again@example.com", "203.0.113.22");
  await signIn(page, "again@example.com");
  await expect(heading(page, "Welcome, Ana")).toBeVisible();
  const elsewhere = await request.post("http://127.0.0.1:4174/api/v1/auth/sign-in", {
    data: { email: "again@example.com", password },
  });
  expect(elsewhere.status()).toBe(200);

  await page.goto("/app");
  await expect(page.getByRole("alert")).toContainText(notice);
  await page.getByLabel("Email").fill("again@example.com");
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(heading(page, "Welcome, Ana")).toBeVisible();
});

test("the back button shows nothing private after signing out", async ({ page, request }) => {
  await createAccount(request, "back@example.com", "203.0.113.23");
  await signIn(page, "back@example.com");
  await expect(heading(page, "Welcome, Ana")).toBeVisible();
  // Leaves two private pages in the history.
  await page.goto("/app/unknown");
  await page.goto("/app");
  await expect(heading(page, "Welcome, Ana")).toBeVisible();
  const [cookie] = await page.context().cookies();

  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(heading(page, "Sign in")).toBeFocused();
  await expect(page).toHaveURL("/auth/sign-in");
  await expect(page.getByRole("alert")).toHaveCount(0);
  expect(await page.context().cookies()).toEqual([]);

  await page.goBack();
  await expect(heading(page, "Sign in")).toBeVisible();
  await expect(page).toHaveURL("/auth/sign-in");
  await expect(page.getByText("Welcome, Ana")).toHaveCount(0);

  // The old cookie is of no use, even to someone who copied it.
  await page.context().addCookies([cookie!]);
  await page.goto("/app");
  await expect(page).toHaveURL("/auth/sign-in");
});

test("a user signs in and out with only the keyboard", async ({ page, request }) => {
  await createAccount(request, "keyboard-sign-in@example.com", "203.0.113.24");
  await page.goto("/auth/sign-in");
  await expect(heading(page, "Sign in")).toBeFocused();
  await page.keyboard.press("Tab");
  await expect(page.getByLabel("Email")).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.getByText("Enter a valid email address.")).toBeVisible();
  await expect(page.getByLabel("Email")).toBeFocused();
  await page.keyboard.type("keyboard-sign-in@example.com");
  await page.keyboard.press("Tab");
  await page.keyboard.type(password);
  await page.keyboard.press("Enter");

  await expect(heading(page, "Welcome, Ana")).toBeFocused();
  await page.keyboard.press("Shift+Tab");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(heading(page, "Sign in")).toBeFocused();
});

test("an email is blocked after five wrong passwords", async ({ page, request }) => {
  await createAccount(request, "blocked@example.com", "203.0.113.25");
  await signIn(page, "blocked@example.com", "wrong");
  const alert = page.getByRole("alert");
  await expect(alert).toHaveText("The email or password is incorrect.");
  for (let failure = 2; failure <= 5; failure++) {
    const answer = page.waitForResponse("**/auth/sign-in");
    // eslint-disable-next-line no-await-in-loop -- the order matters
    await page.getByRole("button", { name: "Sign in" }).click();
    // eslint-disable-next-line no-await-in-loop -- the order matters
    expect((await answer).status()).toBe(401);
  }
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(alert).toHaveText("Too many attempts. Try again later.");
});

test("the pages fit mobile, tablet, and desktop screens", async ({ page, request }, testInfo) => {
  await createAccount(request, "sign-in-widths@example.com", "203.0.113.26");
  await page.goto("/auth/sign-in?notice=signed-out-elsewhere");
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("Enter your password.")).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: notice })).toBeVisible();
  await expectToFit(page, testInfo, "notice");
  await signIn(page, "sign-in-widths@example.com", "wrong");
  await expect(page.getByText("The email or password is incorrect.")).toBeVisible();
  await expectToFit(page, testInfo, "wrong");
  await signIn(page, "sign-in-widths@example.com");
  await expect(heading(page, "Welcome, Ana")).toBeVisible();
  await expectToFit(page, testInfo, "private");
});
