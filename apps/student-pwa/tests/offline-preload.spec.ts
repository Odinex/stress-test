import { test, expect } from "@playwright/test";

test.describe("Offline pre-cache (Workbox / Service Worker)", () => {
  test.beforeEach(async ({ page }) => {
    await page.addInitScript(() => {
      sessionStorage.setItem("kbnp_session_token", "e2e-seed-token");
    });
  });

  test("preload=1 warms the cache; scenes, scenario JSON and subtitles keep working with the network severed", async ({
    page,
    context,
  }) => {
    await page.goto("/?preload=1");
    await expect(page.getByTestId("preload-status")).toContainText("офлайн", { timeout: 20000 });
    await page.evaluate(() => navigator.serviceWorker.ready);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Предупреждение за съдържание" })).toBeVisible();

    await context.setOffline(true);

    await page.goto("/");
    await expect(page.getByRole("heading", { name: "Предупреждение за съдържание" })).toBeVisible();
    await page.getByRole("button", { name: "Разбрах, продължи" }).click();
    await expect(page.getByRole("heading", { name: "Събота, 21:00" })).toBeVisible();
    await page.getByRole("button", { name: "Продължи" }).first().click();
    await expect(page.getByRole("heading", { name: "Кухнята" })).toBeVisible();

    const subtitle = await page.evaluate(async () => {
      const res = await fetch("/subtitles/house-party.bg.vtt");
      return { status: res.status, body: res.ok ? await res.text() : "" };
    });
    expect(subtitle.status).toBe(200);
    expect(subtitle.body).toContain("WEBVTT");

    const scenario = await page.evaluate(async () => {
      const res = await fetch("/scenarios/bg/house-party.v1.json");
      return { status: res.status, body: res.ok ? await res.text() : "" };
    });
    expect(scenario.status).toBe(200);
    expect(scenario.body).toContain("house-party");

    const helplines = await page.evaluate(async () => {
      const res = await fetch("/scenarios/helplines.bg.v1.json");
      return res.status;
    });
    expect(helplines).toBe(200);
  });
});
