import { test, expect, type Page } from "@playwright/test";
import AxeBuilder from "@axe-core/playwright";

const VALID_CODE = "123456";
const SESSION_ID = "11111111-1111-4111-8111-111111111111";
const PARTICIPANT_TOKEN = "e2e-participant-token";

function mockJoinSuccess(page: Page) {
  return page.route("**/api/sessions/join", (route) =>
    route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        sessionId: SESSION_ID,
        sessionParticipantToken: PARTICIPANT_TOKEN,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000).toISOString(),
      }),
    }),
  );
}

test.describe("Zero-registration session join", () => {
  test("manual 6-digit code reaches scenario entry, sets no cookies, scrubs code from URL", async ({
    page,
    context,
  }) => {
    await mockJoinSuccess(page);
    await page.goto("/");

    const codeInput = page.getByLabel("6-цифрен код");
    await expect(codeInput).toBeVisible();
    expect(await codeInput.getAttribute("inputMode")).toBe("numeric");
    expect(await codeInput.getAttribute("maxLength")).toBe("6");

    await codeInput.fill(VALID_CODE);
    await page.getByRole("button", { name: "Присъедини се" }).click();

    await expect(page.getByRole("heading", { name: "Предупреждение за съдържание" })).toBeVisible({
      timeout: 15000,
    });
    await expect(page.getByRole("button", { name: "Помощ сега" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Стоп / Пропусни сцена" })).toBeVisible();

    expect(await context.cookies()).toEqual([]);
    expect(page.url()).not.toContain(VALID_CODE);
    await expect
      .poll(() => page.evaluate(() => sessionStorage.getItem("kbnp_session_token")))
      .toBe(PARTICIPANT_TOKEN);
    await expect
      .poll(() => page.evaluate(() => sessionStorage.getItem("kbnp_session_id")))
      .toBe(SESSION_ID);
  });

  test("QR deep-link /?code=XXXXXX joins instantly without manual entry", async ({ page, context }) => {
    await mockJoinSuccess(page);
    await page.goto(`/?code=${VALID_CODE}`);

    await expect(page.getByRole("heading", { name: "Предупреждение за съдържание" })).toBeVisible({
      timeout: 15000,
    });
    expect(await context.cookies()).toEqual([]);
    expect(page.url()).not.toContain(VALID_CODE);
  });

  test("invalid code shows Bulgarian error feedback and stays on join view", async ({ page }) => {
    await page.route("**/api/sessions/join", (route) =>
      route.fulfill({
        status: 401,
        contentType: "application/json",
        body: JSON.stringify({ error: "invalid_code", retryAfterMs: 1000 }),
      }),
    );
    await page.goto("/");
    await page.getByLabel("6-цифрен код").fill("000000");
    await page.getByRole("button", { name: "Присъедини се" }).click();

    await expect(page.getByRole("alert")).toContainText("Невалиден код");
    await expect(page.getByLabel("6-цифрен код")).toBeVisible();
  });

  test("throttled code shows backoff feedback", async ({ page }) => {
    await page.route("**/api/sessions/join", (route) =>
      route.fulfill({
        status: 429,
        contentType: "application/json",
        body: JSON.stringify({ error: "locked", retryAfterMs: 8000 }),
      }),
    );
    await page.goto("/");
    await page.getByLabel("6-цифрен код").fill("000000");
    await page.getByRole("button", { name: "Присъедини се" }).click();

    await expect(page.getByRole("alert")).toContainText("Твърде много неуспешни опити");
  });

  test("expired session (410) shows feedback and clears stored credentials", async ({ page }) => {
    await page.route("**/api/sessions/join", (route) =>
      route.fulfill({
        status: 410,
        contentType: "application/json",
        body: JSON.stringify({ error: "expired" }),
      }),
    );
    await page.goto("/");
    await page.getByLabel("6-цифрен код").fill(VALID_CODE);
    await page.getByRole("button", { name: "Присъедини се" }).click();

    await expect(page.getByRole("alert")).toContainText("сесия вече е изтекла");
    expect(await page.evaluate(() => sessionStorage.getItem("kbnp_session_token"))).toBeNull();
    expect(await page.evaluate(() => sessionStorage.getItem("kbnp_session_id"))).toBeNull();
  });

  test("malformed ?code= deep-link resets the input and shows why auto-join did not fire", async ({
    page,
  }) => {
    await page.goto("/?code=12ab");
    await expect(page.getByRole("alert")).toContainText("Невалиден код");
    await expect(page.getByLabel("6-цифрен код")).toHaveValue("");
    await expect(page.getByRole("button", { name: "Присъедини се" })).toBeDisabled();
  });

  test("join view has zero WCAG 2.1 AA violations and sets no cookies", async ({ page, context }) => {
    await page.goto("/");
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
      .analyze();
    expect(results.violations).toEqual([]);
    expect(await context.cookies()).toEqual([]);
  });
});
