import { generateDocument } from "../src/model/generate";
import { documentToText } from "../src/model/serialize";
import { expect, openFile, openMaker, test } from "./helpers";

// Behaviour only: no time is judged. A watcher in the page notes whether the
// "Checking..." line was ever shown, because on a map of 5,000 roads the line
// is up only while the Check runs.

test("the Check on a map of 5,000 roads says Checking... and then settles (report only)", async ({ page }) => {
  test.setTimeout(120_000);
  const doc = generateDocument(5000, 1);
  await openMaker(page);

  await page.evaluate(() => {
    const line = document.getElementById("problems-checking")!;
    const w = window as unknown as { __checkingSeen: string[] };
    w.__checkingSeen = [];
    new MutationObserver(() => {
      if (!line.hidden) w.__checkingSeen.push(line.textContent ?? "");
    }).observe(line, { attributes: true, childList: true, characterData: true, subtree: true });
  });
  await expect(page.locator("#problems-checking")).toHaveAttribute("role", "status");

  await openFile(page, {
    name: "five-thousand.map.json",
    mimeType: "application/json",
    buffer: Buffer.from(documentToText(doc)),
  });
  await expect(page.locator("#status-line")).toContainText("five-thousand.map.json", { timeout: 30_000 });

  // The blank map already says "No problems", so first wait for the line to
  // have been shown, then for it to go away and the no-problem line to stand.
  const seen = (): Promise<string[]> =>
    page.evaluate(() => (window as unknown as { __checkingSeen: string[] }).__checkingSeen);
  await expect.poll(async () => (await seen()).includes("Checking..."), { timeout: 60_000 }).toBe(true);
  await expect(page.locator("#problems-checking")).toBeHidden({ timeout: 60_000 });
  await expect(page.locator("#problems-body")).toHaveText(/No problems/, { timeout: 60_000 });
});
