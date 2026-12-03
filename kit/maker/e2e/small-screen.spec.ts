import { expect, openMaker, test } from "./helpers";

test.describe("small screen", () => {
  test.use({ viewport: { width: 375, height: 700 } });

  test("shows the note, two tabs and no Tools; Try it is usable with 44 px targets", async ({ page }) => {
    await openMaker(page);
    await expect(page.locator("#narrow-note")).toBeVisible();
    await expect(page.locator("#toolbar")).toBeHidden();
    await expect(page.locator("#view-tabs")).toBeVisible();
    for (const id of ["btn-open", "btn-save"]) await expect(page.locator(`#${id}`)).toBeVisible();
    await expect(page.locator("#problems")).toBeVisible();

    await page.locator("#tab-draw").focus();
    await page.keyboard.press("ArrowRight");
    await expect(page.locator("#tab-try")).toHaveAttribute("aria-selected", "true");
    await expect(page.locator("#tab-try")).toBeFocused();
    await expect(page.locator("#try-it")).toBeVisible();
    await expect(page.locator("#editor")).toBeHidden();

    for (const id of ["try-start", "try-destination", "try-flat", "try-tilted", "try-fit"]) {
      const box = await page.locator(`#${id}`).boundingBox();
      expect(box, id).not.toBeNull();
      expect(box!.height, id).toBeGreaterThanOrEqual(44);
      expect(box!.x + box!.width, id).toBeLessThanOrEqual(375);
    }
    await page.keyboard.press("Shift+Tab");
    await page.locator("#tab-try").focus();
    await page.keyboard.press("ArrowLeft");
    await expect(page.locator("#editor")).toBeVisible();
  });
});

test.describe("wide screen", () => {
  test.use({ viewport: { width: 720, height: 800 } });

  test("offers every Tool at 720 px", async ({ page }) => {
    await openMaker(page);
    await expect(page.locator("#narrow-note")).toBeHidden();
    for (const id of ["select", "road", "place", "area", "block", "building"]) {
      await expect(page.locator(`#tool-${id}`)).toBeVisible();
    }
    // A tool that does nothing yet is hidden.
    await expect(page.locator("#tool-picture")).toBeHidden();
    await expect(page.locator("#view-tabs")).toBeHidden();
  });
});
