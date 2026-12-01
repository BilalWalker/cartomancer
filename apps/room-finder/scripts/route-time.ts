// Times Engine.setDestination between Rooms of the clinic map.
// Run with: npm run route-time
// Reads the clock here, in scripts/, never in src/. Sets no threshold.
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { Engine } from "@kit/index.js";

import { ENGINE_OPTIONS } from "../src/engine-options.js";

import { summarise } from "./route-time-summary.js";

const WARM_UP_CALLS = 20;
const TIMED_CALLS = 500;
const SEED = 20261204;

const mapPath = fileURLToPath(new URL("../maps/clinic.map.json", import.meta.url));
const outPath = fileURLToPath(new URL("../test-results/route-time.json", import.meta.url));

const engine = new Engine(ENGINE_OPTIONS);
const loaded = engine.loadMap(readFileSync(mapPath, "utf8"));
if ("errors" in loaded) throw new Error(loaded.errors[0]?.message ?? "The clinic map did not load.");

const places = engine.getPlaces();
const roadCount = engine.getMap()?.roads.length ?? 0;
if (places.length < 2) throw new Error("The clinic map needs at least two Rooms to time routes.");

// Small seeded generator (mulberry32), so every run times the same pairs.
let state = SEED >>> 0;
function rng(): number {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

let failures = 0;

function oneCall(timed: boolean): number | undefined {
  const startIndex = Math.floor(rng() * places.length);
  let endIndex = Math.floor(rng() * (places.length - 1));
  if (endIndex >= startIndex) endIndex += 1;
  const start = places[startIndex]!;
  const end = places[endIndex]!;
  const fed = engine.feedPosition({ x: start.x, y: start.y, headingDegrees: 0 }, 0);
  if (fed) throw new Error(fed.message);
  const before = performance.now();
  const answer = engine.setDestination({ placeId: end.id });
  const after = performance.now();
  if (!("parts" in answer)) failures += 1;
  return timed ? after - before : undefined;
}

for (let i = 0; i < WARM_UP_CALLS; i++) oneCall(false);
console.log(`Warm-up: ${WARM_UP_CALLS} untimed calls first.`);
failures = 0;

const samples: number[] = [];
for (let i = 0; i < TIMED_CALLS; i++) samples.push(oneCall(true) as number);

const summary = summarise(samples);
const fmt = (n: number): string => n.toFixed(3);
console.log(`Map roads: ${roadCount}, places: ${places.length}`);
console.log(`Timed setDestination calls: ${summary.count}`);
console.log(`Median: ${fmt(summary.medianMs)} ms`);
console.log(`95th percentile: ${fmt(summary.p95Ms)} ms`);
console.log(`Max: ${fmt(summary.maxMs)} ms`);
console.log(`Mean: ${fmt(summary.meanMs)} ms`);
console.log(`Calls that did not return a route: ${failures}`);

mkdirSync(dirname(outPath), { recursive: true });
writeFileSync(
  outPath,
  JSON.stringify({ roadCount, placeCount: places.length, warmUpCalls: WARM_UP_CALLS, failures, ...summary }, null, 2) + "\n",
  "utf8",
);
console.log(`Wrote ${outPath}`);
