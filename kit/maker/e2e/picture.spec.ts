import { counts, countPixels, engineAccepts, expect, history, openFile, openMaker, saveText, test } from "./helpers";
import type { Page } from "@playwright/test";

/** A plain blue PNG of the given size, made by the page's own canvas. */
async function bluePng(page: Page, width: number, height: number): Promise<Buffer> {
  const bytes = await page.evaluate(
    async ({ w, h }) => {
      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d")!;
      ctx.fillStyle = "#0000ff";
      ctx.fillRect(0, 0, w, h);
      const blob = await new Promise<Blob>((done) => canvas.toBlob((b) => done(b!), "image/png"));
      return Array.from(new Uint8Array(await blob.arrayBuffer()));
    },
    { w: width, h: height },
  );
  return Buffer.from(bytes);
}

/** Sets the Strength slider as a person letting go of it would. */
async function setStrength(page: Page, percent: number): Promise<void> {
  await page.evaluate((value) => {
    const range = document.getElementById("picture-strength") as HTMLInputElement;
    range.value = String(value);
    range.dispatchEvent(new Event("input", { bubbles: true }));
    range.dispatchEvent(new Event("change", { bubbles: true }));
  }, percent);
}

const BLUE = { r: 0, g: 0, b: 255 };

test("the Picture tool puts a chosen picture under the map, sizes and fades it, and the map file keeps its name only", async ({ page }) => {
  await openMaker(page);
  await expect(page.locator("#picture-row")).toBeHidden();
  await page.click("#tool-picture");
  await expect(page.locator("#picture-row")).toBeVisible();
  await expect(page.locator("#picture-message")).toContainText("Choose a floor plan");
  await expect(page.locator("#btn-picture-remove")).toBeDisabled();

  // Choose a 400 by 300 picture: it fits the 800 by 600 work area at twice its size.
  const chooser = page.waitForEvent("filechooser");
  await page.click("#btn-picture-choose");
  await (await chooser).setFiles({ name: "ground floor.png", mimeType: "image/png", buffer: await bluePng(page, 400, 300) });
  await expect(page.locator("#picture-message")).toContainText("ground-floor.png lies under the map");
  await expect(page.locator("#picture-width")).toHaveValue("800");
  await expect(page.locator("#picture-strength")).toHaveValue("50");
  expect((await history(page)).undo).toBe(1);

  // At full strength the editor shows the picture's own blue; faded away, none of it.
  await setStrength(page, 100);
  await expect.poll(() => countPixels(page, BLUE, 8)).toBeGreaterThan(10_000);
  await setStrength(page, 0);
  await expect.poll(() => countPixels(page, BLUE, 8)).toBeLessThan(50);

  // Half the width: still drawn, smaller.
  await setStrength(page, 100);
  await expect.poll(() => countPixels(page, BLUE, 8)).toBeGreaterThan(10_000);
  const whole = await countPixels(page, BLUE, 8);
  await page.fill("#picture-width", "400");
  await page.locator("#picture-width").dispatchEvent("change");
  await expect.poll(() => countPixels(page, BLUE, 8)).toBeLessThan(whole * 0.4);

  // The map file holds the name, the scale and the strength, not the picture; the kit loads it.
  const text = await saveText(page);
  expect(engineAccepts(text).ok).toBe(true);
  expect(JSON.parse(text).backgroundPicture).toEqual({ ref: "ground-floor.png", scale: 1, opacity: 1 });
  expect(text).not.toContain("data:");

  // Undo takes back the width; Remove takes the picture away, and undo brings it back.
  await page.click("#btn-undo");
  await expect(page.locator("#picture-width")).toHaveValue("800");
  await page.click("#btn-picture-remove");
  await expect(page.locator("#picture-message")).toHaveText("The picture is gone from under the map.");
  await expect.poll(() => countPixels(page, BLUE, 8)).toBeLessThan(50);
  expect(JSON.parse(await saveText(page)).backgroundPicture).toBeUndefined();
  await page.click("#btn-undo");
  await expect.poll(() => countPixels(page, BLUE, 8)).toBeGreaterThan(10_000);

  // Drawing over it works as on an empty map.
  await page.click("#tool-place");
  await expect(page.locator("#picture-row")).toBeHidden();
  expect((await counts(page)).places).toBe(0);
});

test("a file that is not a picture is said, and the map keeps no picture", async ({ page }) => {
  await openMaker(page);
  await page.click("#tool-picture");
  const chooser = page.waitForEvent("filechooser");
  await page.click("#btn-picture-choose");
  await (await chooser).setFiles({ name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not a picture") });
  await expect(page.locator("#picture-message")).toContainText("not a picture this page can show");
  expect(JSON.parse(await saveText(page)).backgroundPicture).toBeUndefined();
});

test("a map file that names a picture asks for it, and the picture chosen keeps the map's width and strength", async ({ page }) => {
  await openMaker(page);
  const map = {
    formatVersion: 1,
    nodes: [
      { id: "n1", x: 100, y: 300 },
      { id: "n2", x: 700, y: 300 },
    ],
    roads: [{ id: "r1", fromNodeId: "n1", toNodeId: "n2", width: 8, kind: "main" }],
    places: [],
    blockedAreas: [],
    props: [],
    backgroundPicture: { ref: "plan.png", scale: 1.5, opacity: 1 },
    style: { colors: {}, lineStyles: {} },
  };
  await openFile(page, { name: "traced.map.json", mimeType: "application/json", buffer: Buffer.from(JSON.stringify(map)) });
  await page.click("#tool-picture");
  await expect(page.locator("#picture-message")).toContainText("This map traces over plan.png");
  await expect(page.locator("#picture-width")).toBeDisabled();
  await expect(page.locator("#picture-strength")).toHaveValue("100");
  expect(await countPixels(page, BLUE, 8)).toBeLessThan(50);

  const before = (await history(page)).undo;
  const chooser = page.waitForEvent("filechooser");
  await page.click("#btn-picture-choose");
  await (await chooser).setFiles({ name: "plan.png", mimeType: "image/png", buffer: await bluePng(page, 200, 100) });
  await expect(page.locator("#picture-message")).toContainText("plan.png lies under the map");
  await expect(page.locator("#picture-width")).toHaveValue("300");
  expect((await history(page)).undo).toBe(before);
  await expect.poll(() => countPixels(page, BLUE, 8)).toBeGreaterThan(1_000);
  expect(JSON.parse(await saveText(page)).backgroundPicture).toEqual({ ref: "plan.png", scale: 1.5, opacity: 1 });
});
