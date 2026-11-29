// Pure logic of the kit's Kiro hooks (kit/.kiro/hooks). The runners next to this file do the IO.
// Erasable syntax only, node: imports only.

/** Every string found anywhere in a JSON value, depth first. */
function allStrings(value: unknown, out: string[] = []): string[] {
  if (typeof value === 'string') out.push(value);
  else if (Array.isArray(value)) for (const v of value) allStrings(v, out);
  else if (typeof value === 'object' && value !== null) for (const v of Object.values(value)) allStrings(v, out);
  return out;
}

/**
 * The path of the saved map file in the hook input. Kiro does not document every field name, so
 * the first string anywhere in the input that ends in `.map.json` is taken. Null when there is none.
 */
export function mapPathFromInput(input: unknown): string | null {
  return allStrings(input).find((s) => s.endsWith('.map.json')) ?? null;
}

/** One group of test commands run by the task hook. */
export interface TestGroup { name: string; command: string; args: string[] }

const TAIL_LINES = 20;

/**
 * Plain-words result of running the test groups. `code` is the exit code, or null when the command
 * could not be started (then `command` says which one and `output` holds the reason).
 * Pass: one line with the number of checks that ran. Fail: the first failed group and the last
 * 20 lines of its output.
 */
export function summariseRun(
  results: { name: string; code: number | null; output: string; command?: string }[],
): { ok: boolean; text: string } {
  const failed = results.find((r) => r.code !== 0);
  if (failed === undefined) {
    const names = results.map((r) => r.name).join(', ');
    return { ok: true, text: `Kit tests passed: ${results.length} ${results.length === 1 ? 'check' : 'checks'} ran (${names}).` };
  }
  if (failed.code === null) {
    const which = failed.command ?? failed.name;
    const reason = failed.output.trim();
    return { ok: false, text: `Kit tests: the command "${which}" for the group ${failed.name} could not be started${reason === '' ? '.' : `: ${reason}`}` };
  }
  const lines = failed.output.replace(/\r\n/g, '\n').replace(/\n+$/, '').split('\n');
  const tail = lines.slice(-TAIL_LINES).join('\n');
  return { ok: false, text: `Kit tests failed in the group ${failed.name} (exit code ${failed.code}). Last ${Math.min(lines.length, TAIL_LINES)} lines of its output:\n${tail}` };
}

/** Plain-words line(s) for the result of loading a map file. `ok` is true when the map loaded. */
export function describeMapLoad(
  file: string,
  result: { roadCount: number; blockedCount: number } | { errors: string[] },
): { ok: boolean; text: string } {
  if ('errors' in result) {
    const lines = result.errors.map((e) => `- ${e}`).join('\n');
    return { ok: false, text: `The map file ${file} could not be loaded:\n${lines}` };
  }
  const roads = `${result.roadCount} ${result.roadCount === 1 ? 'road' : 'roads'}`;
  const left =
    result.blockedCount === 0
      ? 'no road left out'
      : `${result.blockedCount} ${result.blockedCount === 1 ? 'road' : 'roads'} left out because ${result.blockedCount === 1 ? 'it crosses' : 'they cross'} a blocked area`;
  return { ok: true, text: `Map file ${file} loads: ${roads}, ${left}.` };
}
