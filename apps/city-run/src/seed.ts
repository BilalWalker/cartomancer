/**
 * The seed from a `?seed=N` query (a whole number from 0 to 2147483646),
 * or `fallback` when the query has none or a bad one.
 */
export function seedFromQuery(search: string, fallback: number): number {
  const match = /(?:^|[?&])seed=(\d{1,10})(?:&|$)/.exec(search);
  if (match === null) return fallback;
  const value = Number(match[1]);
  return value <= 2147483646 ? value : fallback;
}
