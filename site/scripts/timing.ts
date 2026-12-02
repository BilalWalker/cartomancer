// Timing_Harness for the site: runs the site's Default_Suite (site/tests) alone once, then three
// copies at once, and fails when any single test took 1000 ms or more in any run.
// Run with `npm run test:timing`. The pure part is shared with the maker's harness.
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { LIMIT_MS, decide, formatLine, parseVitestJson, slowest, type TestTiming } from "../../kit/maker/scripts/timing-core";

const root = resolve(import.meta.dirname, "..");
const vitestBin = join(root, "node_modules", "vitest", "vitest.mjs");

function runVitest(label: string, outFile: string): Promise<number> {
  return new Promise((done, fail) => {
    const child = spawn(
      process.execPath,
      [vitestBin, "--run", "--reporter=json", `--outputFile=${outFile}`],
      { cwd: root, stdio: ["ignore", "ignore", "inherit"] },
    );
    child.on("error", fail);
    child.on("close", (code) => {
      console.log(`Run "${label}" finished (vitest exit code ${code}).`);
      done(code ?? 1);
    });
  });
}

async function main(): Promise<number> {
  const dir = mkdtempSync(join(tmpdir(), "site-timing-"));
  const timings: TestTiming[] = [];
  let failedRuns = 0;
  try {
    const labels = ["alone", "together-1", "together-2", "together-3"];
    const files = labels.map((l) => join(dir, `${l}.json`));

    const aloneCode = await runVitest(labels[0]!, files[0]!);
    const together = await Promise.all([1, 2, 3].map((i) => runVitest(labels[i]!, files[i]!)));
    failedRuns = [aloneCode, ...together].filter((c) => c !== 0).length;

    labels.forEach((label, i) => {
      timings.push(...parseVitestJson(label, readFileSync(files[i]!, "utf8")));
    });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }

  console.log("\nSlowest ten tests over the four runs:");
  for (const t of slowest(timings, 10)) console.log(formatLine(t));

  const verdict = decide(timings, LIMIT_MS);
  if (!verdict.pass) {
    console.log(`\nFAIL: ${verdict.offenders.length} test run(s) took ${LIMIT_MS} ms or more:`);
    for (const t of verdict.offenders) console.log(formatLine(t));
  }
  if (failedRuns > 0) console.log(`\nFAIL: ${failedRuns} of 4 runs had failing tests.`);
  if (verdict.pass && failedRuns === 0) console.log(`\nOK: every test under ${LIMIT_MS} ms in all four runs.`);
  return verdict.pass && failedRuns === 0 ? 0 : 1;
}

main().then(
  (code) => process.exit(code),
  (err: unknown) => {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  },
);
