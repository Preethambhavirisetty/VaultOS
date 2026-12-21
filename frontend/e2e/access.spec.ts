import { test, expect } from "@playwright/test";
test("register, open the dashboard and sign out", async ({ page }) => {
  let signed = false;
  await page.route("**/api/**", (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === "/api/register") signed = true;
    if (path === "/api/logout") signed = false;
    if (path === "/api/me" && !signed)
      return route.fulfill({ status: 401, json: { detail: "Sign in" } });
    return route.fulfill({
      json:
        path === "/api/banking"
          ? { accounts: [], connections: [], activity: [], manual: [] }
          : path === "/api/logout"
            ? { ok: true }
            : { name: "test" },
    });
  });
  await page.goto("/");
  await page.getByRole("link", { name: /Create an account/ }).click();
  await page.getByLabel("Email address").fill("test@example.com");
  await page
    .getByLabel("Password", { exact: true })
    .fill("a long test password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("heading", { name: "Financial overview" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
});
