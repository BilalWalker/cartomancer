// Pure part of the Timing_Harness: no process, no file, no clock.

export const LIMIT_MS = 1000;

export interface TestTiming {
  readonly run: string;
  readonly file: string;
  readonly name: string;
  readonly durationMs: number;
}

interface JsonAssertion {
  fullName?: unknown;
  title?: unknown;
  duration?: unknown;
}

interface JsonFile {
  name?: unknown;
  assertionResults?: unknown;
}

/** Reads the vitest JSON reporter output. Throws a plain message when it does not fit. */
export function parseVitestJson(run: string, text: string): TestTiming[] {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`Run "${run}": the vitest output is not valid JSON.`);
  }
  const files = (data as { testResults?: unknown } | null)?.testResults;
  if (!Array.isArray(files)) {
    throw new Error(`Run "${run}": the vitest output has no "testResults" list.`);
  }
  const out: TestTiming[] = [];
  for (const f of files as JsonFile[]) {
    const file = typeof f.name === "string" ? f.name : "(unknown file)";
    const tests = Array.isArray(f.assertionResults) ? (f.assertionResults as JsonAssertion[]) : [];
    for (const t of tests) {
      const name =
        typeof t.fullName === "string" ? t.fullName : typeof t.title === "string" ? t.title : "(unnamed test)";
      const durationMs = typeof t.duration === "number" && Number.isFinite(t.duration) ? t.duration : 0;
      out.push({ run, file, name, durationMs });
    }
  }
  return out;
}

/** The slowest `count` timings, slowest first. Ties keep input order. */
export function slowest(timings: readonly TestTiming[], count = 10): TestTiming[] {
  return timings
    .map((t, i) => ({ t, i }))
    .sort((a, b) => b.t.durationMs - a.t.durationMs || a.i - b.i)
    .slice(0, count)
    .map((x) => x.t);
}

/** Every test that took the limit or more. */
export function overLimit(timings: readonly TestTiming[], limitMs = LIMIT_MS): TestTiming[] {
  return timings.filter((t) => t.durationMs >= limitMs);
}

export interface Verdict {
  readonly pass: boolean;
  readonly offenders: TestTiming[];
}

export function decide(timings: readonly TestTiming[], limitMs = LIMIT_MS): Verdict {
  const offenders = overLimit(timings, limitMs);
  return { pass: offenders.length === 0, offenders };
}

export function formatLine(t: TestTiming): string {
  return `${t.durationMs.toFixed(0).padStart(6)} ms  [${t.run}]  ${t.name}`;
}
