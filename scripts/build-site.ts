// One-command site build: builds City Run, Room Finder, the maker and the
// landing page, then assembles dist-site/ (page at the root, the three
// others below it). Run from the repository root: npm run build:site
//
// Written in erasable TypeScript so Node runs it directly (no install).

import { spawnSync } from "node:child_process";
import {
  cpSync,
  existsSync,
  mkdirSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export interface BuildStep {
  /** Name printed in progress and failure messages. */
  name: string;
  /** Folder of the project, relative to the repository root. */
  dir: string;
  /** Folder in dist-site/ the output goes to ("" for the page). */
  target: string;
}

/** The builds, in order. The page itself is built last. */
export const BUILD_STEPS: readonly BuildStep[] = [
  { name: "City Run", dir: "apps/city-run", target: "city-run" },
  { name: "Room Finder", dir: "apps/room-finder", target: "room-finder" },
  { name: "maker", dir: "kit/maker", target: "maker" },
  { name: "landing page", dir: "site", target: "" },
];

export const BUILD_COMMAND = "npm run build";
export const OUTPUT_DIR = "dist-site";

/** Runs a command in a folder and returns its exit code. */
export type CommandRunner = (command: string, cwd: string) => number;

export interface BuildSiteOptions {
  root: string;
  run: CommandRunner;
  log?: (line: string) => void;
}

export interface BuildSiteResult {
  ok: boolean;
  /** Name of the build that failed, when ok is false. */
  failed?: string;
  message: string;
  /** Sorted, forward-slash paths of every file in dist-site/ (empty on failure). */
  files: string[];
}

/** Every file below a folder, as sorted forward-slash relative paths. */
export function listFiles(dir: string): string[] {
  const out: string[] = [];
  const walk = (current: string): void => {
    for (const entry of readdirSync(current)) {
      const full = join(current, entry);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(relative(dir, full).split("\\").join("/"));
    }
  };
  if (existsSync(dir)) walk(dir);
  return out.sort();
}

function fail(root: string, name: string, why: string, log: (l: string) => void): BuildSiteResult {
  rmSync(join(root, OUTPUT_DIR), { recursive: true, force: true });
  const message = `Build failed: ${name}. ${why}`;
  log(message);
  return { ok: false, failed: name, message, files: [] };
}

export function buildSite(options: BuildSiteOptions): BuildSiteResult {
  const { root, run } = options;
  const log = options.log ?? (() => {});
  const out = join(root, OUTPUT_DIR);

  rmSync(out, { recursive: true, force: true });

  for (const step of BUILD_STEPS) {
    const cwd = join(root, step.dir);
    // Remove old output so a build that writes nothing cannot pass on stale files.
    rmSync(join(cwd, "dist"), { recursive: true, force: true });
    log(`Building ${step.name}...`);
    let code: number;
    try {
      code = run(BUILD_COMMAND, cwd);
    } catch (error) {
      const text = error instanceof Error ? error.message : String(error);
      return fail(root, step.name, `The build could not run: ${text}`, log);
    }
    if (code !== 0) {
      return fail(root, step.name, `The build exited with code ${code}.`, log);
    }
    if (!existsSync(join(cwd, "dist", "index.html"))) {
      return fail(root, step.name, "The build wrote no index.html.", log);
    }
  }

  try {
    mkdirSync(out, { recursive: true });
    // Page first, then the three others below it.
    const ordered = [...BUILD_STEPS].sort((a, b) => Number(a.target !== "") - Number(b.target !== ""));
    for (const step of ordered) {
      cpSync(join(root, step.dir, "dist"), join(out, step.target), { recursive: true });
    }
  } catch (error) {
    const text = error instanceof Error ? error.message : String(error);
    return fail(root, "assemble", `Copying the output failed: ${text}`, log);
  }

  for (const entry of ["index.html", ...BUILD_STEPS.filter((s) => s.target).map((s) => `${s.target}/index.html`)]) {
    if (!existsSync(join(out, entry))) {
      return fail(root, "assemble", `The entry page ${entry} is missing.`, log);
    }
  }

  const files = listFiles(out);
  const message = `Site built in ${OUTPUT_DIR}/ (${files.length} files).`;
  log(message);
  return { ok: true, message, files };
}

/** The real runner: runs the command in a shell and shows its output. */
export const shellRunner: CommandRunner = (command, cwd) => {
  const result = spawnSync(command, { cwd, shell: true, stdio: "inherit" });
  if (result.error) throw result.error;
  return result.status ?? 1;
};

function main(): void {
  const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
  const result = buildSite({ root, run: shellRunner, log: (line) => console.log(line) });
  process.exit(result.ok ? 0 : 1);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main();
}
