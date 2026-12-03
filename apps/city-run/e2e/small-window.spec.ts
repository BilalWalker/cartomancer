import { expect, test } from "@playwright/test";

// With the map open, a window too small leaves the full map no height, and
// the HUD says that a view would not start. Once the window is usable
// again every view draws, so the error must go.
test("the view error of a tiny window goes once the window is usable again", async ({ page }) => {
  await page.goto("/?seed=1");
  const message = page.locator("#hud-message");
  await expect(page.locator("#hud-destination")).toHaveText(/^To: .+/, { timeout: 5000 });

  await page.keyboard.press("m");
  await expect(page.locator("#map-overlay")).toBeVisible();
  await page.setViewportSize({ width: 200, height: 200 });
  await expect(message).toHaveText(/A view would not start/, { timeout: 5000 });

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect(message).not.toHaveText(/A view would not start/, { timeout: 5000 });
  const box = await page.locator("#full-map").boundingBox();
  expect(box?.width ?? 0).toBeGreaterThan(200);
  expect(box?.height ?? 0).toBeGreaterThan(200);
});
