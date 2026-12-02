// Speed report: builds a map of 5,000 roads and reports the time of the live
// Check, of writing the map file text and of reading it back. Report only:
// there is no limit and the exit code is 0 unless something throws.
// Run with `npm run measure`.
import { cpus, platform, release, totalmem } from "node:os";
import { performance } from "node:perf_hooks";
import { Engine } from "../../engine/src/index";
import { runCheck } from "../src/model/check";
import { generateDocument } from "../src/model/generate";
import { documentToText, textToDocument } from "../src/model/serialize";

const ROADS = 5000;
const SEED = 1;
const RUNS = 7;

function timeOf<T>(work: () => T): { ms: number; result: T } {
  const start = performance.now();
  const result = work();
  return { ms: performance.now() - start, result };
}

function summary(samples: number[]): string {
  const sorted = [...samples].sort((a, b) => a - b);
  const median = sorted[Math.floor(sorted.length / 2)]!;
  return `median ${median.toFixed(1)} ms, min ${sorted[0]!.toFixed(1)} ms, max ${sorted[sorted.length - 1]!.toFixed(1)} ms`;
}

const made = timeOf(() => generateDocument(ROADS, SEED));
const doc = made.result;
console.log(`Map: ${doc.roads.length} roads, ${doc.nodes.length} nodes, ${doc.places.length} places (seed ${SEED}); built in ${made.ms.toFixed(1)} ms`);
console.log(`Machine: ${cpus()[0]?.model ?? "unknown CPU"} x${cpus().length}, ${Math.round(totalmem() / 2 ** 30)} GiB, ${platform()} ${release()}, node ${process.version}`);

// One run before the counted ones, so that compiling the code is not counted.
const text = documentToText(doc);
runCheck(doc, () => new Engine());
textToDocument(text, new Engine());

const checkTimes: number[] = [];
const writeTimes: number[] = [];
const readTimes: number[] = [];
let problems = 0;
for (let i = 0; i < RUNS; i++) {
  const check = timeOf(() => runCheck(doc, () => new Engine()));
  checkTimes.push(check.ms);
  problems = check.result.length;
  writeTimes.push(timeOf(() => documentToText(doc)).ms);
  const read = timeOf(() => textToDocument(text, new Engine()));
  readTimes.push(read.ms);
  if ("error" in read.result) throw new Error(read.result.error);
}

console.log(`File text: ${(text.length / 1024).toFixed(0)} KiB. The Check found ${problems} problems.`);
console.log(`runCheck:       ${summary(checkTimes)} (${RUNS} runs)`);
console.log(`documentToText: ${summary(writeTimes)} (${RUNS} runs)`);
console.log(`textToDocument: ${summary(readTimes)} (${RUNS} runs)`);
