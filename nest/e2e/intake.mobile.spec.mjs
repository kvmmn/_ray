import { test, expect } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.dirname(fileURLToPath(import.meta.url));
const fixturePng = path.join(root, "fixtures", "tiny.png");

/** Architecture goals from docs/architecture/06-world-intake.md (ms). */
const BUDGET = {
  uploadToPreviewMs: 10_000, // phone load → ack / preview ready
  normalizeMs: 5_000, // doorman normalize (mocked; keep tight)
  previewMs: 30_000, // dry-run preview visible
  confirmToQueueMs: 10_000, // confirm → queue row
};

const PREVIEW = {
  kind: "image-dry-run",
  signals: {
    sharp_edge: 0.2,
    color_warmth: 0.7,
    calm_region: 0.5,
    contrast: 0.3,
    texture: 0.2,
    heterogeneity: 0.25,
  },
  rules: {
    sharp_edge: { name: "tectonic_edge", intensity: 0.2 },
    color_warmth: { name: "ember_warmth", intensity: 0.7 },
    calm_region: { name: "coherent_pool", intensity: 0.5 },
    contrast: { name: "strata_contrast", intensity: 0.3 },
    texture: { name: "eroded_grain", intensity: 0.2 },
    heterogeneity: { name: "vital_mosaic", intensity: 0.25 },
  },
  note: "e2e mock",
  thumbnailDataUrl:
    "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
};

async function mockNestApis(page) {
  let queueItems = [];

  await page.route("**/api/queue", async (route) => {
    const req = route.request();
    if (req.method() === "GET") {
      await route.fulfill({
        status: 200,
        contentType: "application/json",
        body: JSON.stringify({
          ok: true,
          queue: { version: 1, items: queueItems },
        }),
      });
      return;
    }
    if (req.method() === "POST") {
      const body = req.postDataJSON() || {};
      if (body.action === "confirm") {
        queueItems = [
          {
            stubId: body.stubId || "stub-e2e",
            title: "صخره آزمایشی",
            slug: "test-reef",
            order: 0,
          },
        ];
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ok: true,
            message: "رسید · در صف",
            stub: {
              id: queueItems[0].stubId,
              title: queueItems[0].title,
              slug: queueItems[0].slug,
              status: "queued",
            },
            queue: { version: 1, items: queueItems },
          }),
        });
        return;
      }
      if (body.action === "reorder") {
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify({
            ok: true,
            queue: { version: 1, items: queueItems },
          }),
        });
        return;
      }
    }
    await route.fulfill({
      status: 400,
      contentType: "application/json",
      body: JSON.stringify({ ok: false, error: "bad_action" }),
    });
  });

  await page.route("**/api/intake", async (route) => {
    if (route.request().method() !== "POST") {
      await route.fulfill({ status: 405, body: "Method Not Allowed" });
      return;
    }
    // Simulate light normalize latency without exceeding budgets.
    await new Promise((r) => setTimeout(r, 30));
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: JSON.stringify({
        ok: true,
        message: "پیش‌نمایش آماده",
        stub: {
          id: "stub-e2e",
          title: "صخره آزمایشی",
          slug: "test-reef",
          status: "awaiting-confirm",
          surface: { width: 10, height: 10 },
        },
        preview: PREVIEW,
      }),
    });
  });
}

test.describe("nest world intake (mobile)", () => {
  test("gallery → title → preview → confirm → queue with timings", async ({
    page,
  }, testInfo) => {
    const timings = {};
    await mockNestApis(page);

    const tNav = Date.now();
    await page.goto("/new.html");
    await expect(page.getByRole("heading", { name: "دنیای تازه" })).toBeVisible();
    timings.navigateMs = Date.now() - tNav;

    await page.locator("#title").fill("صخره آزمایشی");
    await page.locator("#image").setInputFiles(fixturePng);

    const tUpload = Date.now();
    await page.locator("#intake-submit").click();
    await expect(page.locator("#preview-panel")).toBeVisible();
    timings.uploadToPreviewMs = Date.now() - tUpload;
    // Mocked normalize is near-instant; still assert architecture soft budgets.
    timings.normalizeMs = timings.uploadToPreviewMs;
    timings.previewMs = timings.uploadToPreviewMs;

    await expect(page.locator("#preview-signals")).toContainText("گرمای رنگ");

    const tConfirm = Date.now();
    await page.locator("#preview-confirm").click();
    await expect(page.locator("#queue-list .queue-item")).toHaveCount(1);
    await expect(page.locator("#intake-status")).toContainText("رسید");
    timings.confirmToQueueMs = Date.now() - tConfirm;

    // Phone load → «رسید» spans upload+preview+confirm in this UI.
    timings.phoneToResidMs =
      timings.uploadToPreviewMs + timings.confirmToQueueMs;

    console.log(
      JSON.stringify({
        project: testInfo.project.name,
        viewport: page.viewportSize(),
        timings,
        budgets: BUDGET,
      }),
    );

    expect(
      timings.uploadToPreviewMs,
      `upload→preview ${timings.uploadToPreviewMs}ms`,
    ).toBeLessThan(BUDGET.uploadToPreviewMs);
    expect(
      timings.normalizeMs,
      `normalize ${timings.normalizeMs}ms`,
    ).toBeLessThan(BUDGET.normalizeMs);
    expect(timings.previewMs, `preview ${timings.previewMs}ms`).toBeLessThan(
      BUDGET.previewMs,
    );
    expect(
      timings.confirmToQueueMs,
      `confirm→queue ${timings.confirmToQueueMs}ms`,
    ).toBeLessThan(BUDGET.confirmToQueueMs);
    expect(
      timings.phoneToResidMs,
      `phone→رسید ${timings.phoneToResidMs}ms`,
    ).toBeLessThan(BUDGET.uploadToPreviewMs);
  });

  test("login page is usable on a phone viewport", async ({ page }) => {
    await page.goto("/index.html");
    await expect(page.getByRole("heading", { name: "ورود به آشیانه" })).toBeVisible();
    await expect(page.locator("#password")).toBeVisible();
    await expect(page.locator("#gate-form button")).toBeVisible();
  });
});
