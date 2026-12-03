import { expect, test } from "@playwright/test";
import { collectProblems } from "./helpers";

// The route walker in a real browser: the walk button takes the visitor to
// the Room, the step in use is marked, and with reduced motion nothing glides.

test("the walk button takes the visitor along the route to arrival", async ({ page }) => {
  const problems = collectProblems(page);
  await page.goto("/?test#from=entrance&to=reception");
  await expect(page.locator("#step-list li")).toHaveCount(2);
  await expect(page.locator("#step-list li").first()).toHaveAttribute("data-step", "now");
  await expect(page.locator("#step-list li").first()).toHaveAttribute("aria-current", "step");

  const walk = page.locator("#walk-route");
  await expect(walk).toHaveText("Walk the route");
  await expect(walk).toHaveAttribute("aria-pressed", "false");
  await walk.click();
  await expect(walk).toHaveText("Stop walking");
  await expect(walk).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#live-region")).toHaveText("Walking the route to Reception.");

  // 11 m at 3 m a second: a few seconds.
  await expect(page.locator("#guidance")).toHaveText("Reception is here. You have arrived.", { timeout: 15_000 });
  await expect(page.locator("#step-list li").first()).toHaveAttribute("data-step", "walked");
  await expect(page.locator("#step-list li").last()).toContainText("(done)");
  await expect(walk).toHaveText("Walk the route");
  await expect(page.locator("#pick-another")).toBeVisible();
  await expect(page.locator("#live-region")).toHaveText("The walk is done. Pick another room to go on from here.");

  await page.locator("#pick-another").click();
  expect(await page.evaluate(() => document.activeElement?.id)).toBe("chooser-destination-input");

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

test("with reduced motion each press goes to the next turn at once", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.goto("/?test#from=entrance&to=reception");
  const walk = page.locator("#walk-route");
  await expect(walk).toHaveText("Walk to the next turn");
  await walk.click();
  await expect(page.locator("#step-list li").first()).toHaveAttribute("data-step", "walked");
  await expect(page.locator("#step-list li").last()).toHaveAttribute("data-step", "now");
  await expect(page.locator("#guidance")).not.toContainText("arrived");
  await walk.click();
  await expect(page.locator("#guidance")).toHaveText("Reception is here. You have arrived.");
  await expect(walk).toHaveText("Walk to the next turn");
});
