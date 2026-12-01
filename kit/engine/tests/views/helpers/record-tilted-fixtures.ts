/// <reference types="vite/client" />
// Writes the Tilted_View recordings to tests/views/fixtures/recordings/.
// Run with: npx vite-node tests/views/helpers/record-tilted-fixtures.ts
// (from kit/engine). Run it only against a tilted-view.ts whose output is the
// reference; the stored files are what later runs are compared with.

import { recordTiltedScenario, tiltedScenarioNames } from "./tilted-recordings.js";

interface FsLike {
  mkdirSync(path: string, options: { recursive: boolean }): void;
  writeFileSync(path: string, data: string): void;
}
interface UrlLike {
  fileURLToPath(url: string): string;
}

async function main(): Promise<void> {
  // The module names are variables so the type check needs no Node typings.
  const fsName = "node:fs";
  const urlName = "node:url";
  const fs = (await import(fsName)) as FsLike;
  const url = (await import(urlName)) as UrlLike;
  const outDir = url.fileURLToPath(new URL("../fixtures/recordings/", import.meta.url).href);
  fs.mkdirSync(outDir, { recursive: true });
  for (const name of tiltedScenarioNames()) {
    const recording = recordTiltedScenario(name);
    fs.writeFileSync(`${outDir}${name}.json`, `${JSON.stringify(recording)}\n`);
    console.log(`${name}: ${recording.calls.length} calls, ${recording.notices.length} notices`);
  }
}

void main();
