import { test, expect } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

test.describe("House Party E2E walkthrough", () => {
  test("full path: warning -> scene -> decision -> debrief", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Преди да започнем" })).toBeVisible();
    await page.getByRole("button", { name: "Разбрах, продължи" }).click();
    await expect(page.getByRole("heading", { name: "Събота, 21:00" })).toBeVisible();
    await page.getByRole("button", { name: "Продължи" }).first().click();
    await expect(page.getByRole("heading", { name: "Кухнята" })).toBeVisible();
    await page.getByRole("button", { name: "Продължи" }).first().click();
    await expect(page.getByRole("heading", { name: "Какво правиш?" })).toBeVisible();
    await page.getByRole("button", { name: /Отивам до М\./ }).click();
    await expect(page.getByRole("heading", { name: "Тихият подход" })).toBeVisible();
    await page.getByRole("button", { name: "Продължи" }).click();
  });

  test("Stop/Skip escape hatch is reachable", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Разбрах, продължи" }).click();
    await page.getByRole("button", { name: "Стоп / Пропусни сцена" }).click();
    await expect(page.getByText("Всичко е наред")).toBeVisible();
  });

  test("Help Now overlay opens with helpline entries", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Помощ сега" }).click();
    await expect(page.getByRole("dialog", { name: "Помощ сега" })).toBeVisible();
    await expect(page.getByText("116 111")).toBeVisible();
    await expect(page.getByText("124 123")).toBeVisible();
  });

  test("no critical axe violations on main screen", async ({ page }) => {
    await page.goto("/");
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
  });
});
