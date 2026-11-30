import { expect, test } from "@playwright/test";
import { collectProblems } from "./helpers";

test("the page loads with views, destination and guidance", async ({ page }) => {
  const problems = collectProblems(page);
  await page.goto("/?seed=1");

  await expect(page).toHaveTitle("City Run");
  await expect(page.locator("#hud-destination")).toHaveText(/^To: .+/, {
    timeout: 5000,
  });
  await expect(page.locator("#hud-guidance")).not.toHaveText("", {
    timeout: 5000,
  });

  for (const id of ["main-view", "minimap"]) {
    const size = await page.locator(`#${id}`).evaluate((el) => ({
      w: el.clientWidth,
      h: el.clientHeight,
    }));
    expect(size.w, `#${id} width`).toBeGreaterThan(0);
    expect(size.h, `#${id} height`).toBeGreaterThan(0);
    const box = await page.locator(`#${id}`).boundingBox();
    expect(box?.width ?? 0).toBeGreaterThan(0);
    expect(box?.height ?? 0).toBeGreaterThan(0);
  }

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});
