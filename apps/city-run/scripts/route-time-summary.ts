// Pure summary of route-time samples (milliseconds). No clock reads here.

export interface RouteTimeSummary {
  count: number;
  medianMs: number;
  p95Ms: number;
  maxMs: number;
  meanMs: number;
  minMs: number;
}

/**
 * Summarise samples. Non-finite samples are ignored; empty input gives zeros.
 * The median of an even count is the mean of the two middle samples. The 95th
 * percentile is sorted[min(n - 1, floor(0.95 * n))]. The input is not changed.
 */
export function summarise(samplesMs: number[]): RouteTimeSummary {
  const sorted = samplesMs.filter((s) => Number.isFinite(s)).sort((a, b) => a - b);
  const n = sorted.length;
  if (n === 0) return { count: 0, medianMs: 0, p95Ms: 0, maxMs: 0, meanMs: 0, minMs: 0 };

  const mid = Math.floor(n / 2);
  const medianMs = n % 2 === 1 ? (sorted[mid] as number) : ((sorted[mid - 1] as number) + (sorted[mid] as number)) / 2;
  const p95Ms = sorted[Math.min(n - 1, Math.floor(0.95 * n))] as number;
  let total = 0;
  for (const s of sorted) total += s;
  const minMs = sorted[0] as number;
  const maxMs = sorted[n - 1] as number;
  // Rounding in the sum can push the mean a hair outside [min, max]; clamp it.
  const meanMs = Math.min(maxMs, Math.max(minMs, total / n));
  return { count: n, medianMs, p95Ms, maxMs, meanMs, minMs };
}
