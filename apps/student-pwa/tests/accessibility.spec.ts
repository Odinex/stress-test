import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("Student PWA shell accessibility", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      sessionStorage.setItem("kbnp_session_token", "e2e-seed-token");
    });
  });

  test("has no critical WCAG 2.1 AA violations", async ({ page }) => {
    await page.goto("/");
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  });

  test("Help Now button is reachable and visible", async ({ page }) => {
    await page.goto("/");
    const helpButton = page.getByRole("button", { name: "Помощ сега" });
    await expect(helpButton).toBeVisible();
  });

  test("sets no cookies", async ({ page, context }) => {
    await page.goto("/");
    const cookies = await context.cookies();
    expect(cookies).toEqual([]);
  });

  test("has strict CSP header", async ({ page }) => {
    const response = await page.goto("/");
    const csp = response?.headers()["content-security-policy"];
    expect(csp).toContain("default-src 'self'");
    expect(csp).toContain("object-src 'none'");
  });
});
