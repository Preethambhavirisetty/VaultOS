import { expect, test } from "@playwright/test";
test("private account imports a statement and finds the deposit", async ({
  page,
}) => {
  test.skip(
    !process.env.STACK_E2E_URL,
    "Requires a disposable running API and web stack",
  );
  await page.goto(process.env.STACK_E2E_URL + "/register");
  await page
    .getByLabel("Email address")
    .fill("browser-" + Date.now() + "@example.com");
  await page
    .getByLabel("Password", { exact: true })
    .fill("a disposable browser test password");
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(
    page.getByRole("heading", { name: "Financial overview" }),
  ).toBeVisible();
  await page.getByText("Import a statement", { exact: true }).click();
  await page.getByLabel("Account nickname").fill("Test checking");
  await page
    .getByLabel("USD CSV or OFX")
    .setInputFiles({
      name: "sample.csv",
      mimeType: "text/csv",
      buffer: Buffer.from(
        "id,date,name,amount\n1,2026-05-01,Payroll,123.45\n2,2026-05-02,Costco,-3.14",
      ),
    });
  await page.getByRole("button", { name: "Import", exact: true }).click();
  await expect(page.getByText("Statement imported.")).toBeVisible();
  await page.getByLabel("Window").selectOption("range");
  await page.getByLabel("Start date").fill("2026-04-30");
  await page.getByLabel("End date").fill("2026-05-01");
  await expect(page.locator("#activity")).not.toContainText("Costco");
  await expect(page.locator("#activity")).toContainText("Payroll");
  await expect(page.locator("#activity")).toContainText("$123.45");
  await page.getByRole("button", { name: "Sign out" }).click();
  await expect(
    page.getByRole("heading", { name: "Welcome back" }),
  ).toBeVisible();
});
