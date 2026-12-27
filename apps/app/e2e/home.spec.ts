import { expect, test } from "@playwright/test";

test("renders the Hello World heading", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1, name: "Hello World" })).toBeVisible();
});
