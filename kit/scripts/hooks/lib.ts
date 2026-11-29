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
