import { expect, test } from "@playwright/test";
import type { Page } from "@playwright/test";
import { collectProblems } from "./helpers";

test.use({ viewport: { width: 1280, height: 800 }, isMobile: false, hasTouch: false });

interface Probe {
  getSnapshot(): {
    destination: { id: string | null; name: string | null };
    routeLength: number | null;
    steps: string[];
  };
  getPlaces(): { id: string; name: string }[];
}

type Snap = ReturnType<Probe["getSnapshot"]>;

function snap(page: Page): Promise<Snap> {
  return page.evaluate(() => (window as unknown as { __roomFinder: Probe }).__roomFinder.getSnapshot());
}

function places(page: Page): Promise<{ id: string; name: string }[]> {
  return page.evaluate(() => (window as unknown as { __roomFinder: Probe }).__roomFinder.getPlaces());
}

async function tabTo(page: Page, id: string): Promise<void> {
  for (let i = 0; i < 80; i += 1) {
    await page.keyboard.press("Tab");
    const active = await page.evaluate(() => document.activeElement?.id ?? "");
    if (active === id) return;
  }
  throw new Error(`Tab never reached #${id}`);
}

test("typing narrows the list, with a count and a no-match line", async ({ page }) => {
  const problems = collectProblems(page);
  await page.goto("/?test");
  await tabTo(page, "chooser-destination-input");

  const all = await places(page);
  await expect(page.locator("#chooser-destination-list button")).toHaveCount(all.length);

  await page.keyboard.type("EXAM");
  await expect(page.locator("#chooser-destination-list button")).toHaveCount(7);
  await expect(page.locator("#live-region")).toHaveText("7 rooms match.");

  await page.keyboard.type("zzz");
  await expect(page.locator("#chooser-destination-list button")).toHaveCount(0);
  await expect(page.locator("#chooser-destination-message")).toBeVisible();
  await expect(page.locator("#chooser-destination-message")).not.toHaveText("");

  // No match picks nothing and sends no route.
  const idle = await snap(page);
  expect(idle.destination.id).toBeNull();
  expect(idle.routeLength).toBeNull();

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

test("a second pick replaces the Steps and the route", async ({ page }) => {
  const problems = collectProblems(page);
  await page.goto("/?test");
  await tabTo(page, "chooser-destination-input");

  await page.keyboard.type("exam room 3");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await snap(page)).destination.id).toBe("exam-3");
  const first = await snap(page);
  expect(first.steps[first.steps.length - 1]).toContain("Exam Room 3");

  // Back in the field with the keyboard: select the old text and type over it.
  await page.locator("#chooser-destination-input").focus();
  await page.keyboard.press("ControlOrMeta+A");
  await page.keyboard.type("laboratory");
  await page.keyboard.press("Tab");
  await page.keyboard.press("Enter");
  await expect.poll(async () => (await snap(page)).destination.id).toBe("laboratory");
  const second = await snap(page);
  expect(second.steps[second.steps.length - 1]).toContain("Laboratory");
  expect(second.steps.join("|")).not.toContain("Exam Room 3");
  expect(await page.locator("#step-list li").allTextContents()).toEqual(second.steps);

  expect(problems.consoleErrors).toEqual([]);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.failedRequests).toEqual([]);
});

test("a Room pressed with the keyboard keeps the focus", async ({ page }) => {
  const problems = collectProblems(page);
  await page.goto("/?test");
  const all = await places(page);
  const start = all[2]!;
  const destination = all[5]!;

  const pressed = (list: string, id: string) => page.locator(`#chooser-${list}-list button[data-room-id="${id}"]`);
  const focusedRoom = () => page.evaluate(() => document.activeElement?.getAttribute("data-room-id") ?? "");
  const focusedList = () => page.evaluate(() => document.activeElement?.closest("ul")?.id ?? "");

  await pressed("destination", destination.id).focus();
  await page.keyboard.press("Enter");
  await expect(pressed("destination", destination.id)).toHaveAttribute("aria-pressed", "true");
  expect(await focusedRoom()).toBe(destination.id);
  expect(await focusedList()).toBe("chooser-destination-list");

  await pressed("start", start.id).focus();
  await page.keyboard.press("Space");
  await expect(pressed("start", start.id)).toHaveAttribute("aria-pressed", "true");
  expect(await focusedRoom()).toBe(start.id);
  expect(await focusedList()).toBe("chooser-start-list");

  // The arrow keys move inside the list, from the pressed Room.
  await page.keyboard.press("ArrowDown");
  expect(await focusedList()).toBe("chooser-start-list");
  expect(await focusedRoom()).toBe(all[3]!.id);

  // The list is one Tab stop: the next Tab goes on from the pressed Room to
  // the control after the list, not back to the top of the page.
  await page.keyboard.press("Tab");
  expect(await page.evaluate(() => document.activeElement?.id ?? "")).toBe("chooser-destination-input");
  await page.keyboard.press("Shift+Tab");
  expect(await focusedList()).toBe("chooser-start-list");
  expect(await focusedRoom()).toBe(all[3]!.id);
  expect(problems.pageErrors).toEqual([]);
  expect(problems.consoleErrors).toEqual([]);
});
