const { test, expect } = require("@playwright/test");

const base = "https://ai-automation-website-puce.vercel.app";

test("AUTH-001: unauthenticated dashboard access redirects to login", async ({ page }) => {
  await page.goto(base + "/dashboard", { waitUntil: "domcontentloaded" });
  await expect(page).toHaveURL(/\/login(?:[?#].*)?$/, { timeout: 30000 });
  await expect(page.getByRole("heading", { name: "Login to Your Account" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Logout", exact: true })).toHaveCount(0);
  await page.screenshot({ path: "test-results/auth-001.png" });
});

test("NAV-001: homepage login link opens login screen", async ({ page }) => {
  await page.goto(base, { waitUntil: "domcontentloaded" });
  await page.getByRole("link", { name: "Login", exact: true }).click();
  await expect(page).toHaveURL(/\/login(?:[?#].*)?$/);
  await expect(page.getByRole("heading", { name: "Login to Your Account" })).toBeVisible();
});
