import type { Attempt } from "./types";

export const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/** Response time regarded as fluent, per answer. Used only for the speed part of a score. */
export const PAR_MS = 3000;

/**
 * 0–100. Normally the percentage correct. In speed-scored modes 70 points come
 * from accuracy and up to 30 from pace; pace is scaled by accuracy so that
 * fast guessing earns nothing.
 */
export function sessionScore(attempts: Pick<Attempt, "ok" | "ms">[], withSpeed: boolean): number {
  if (!attempts.length) return 0;
  const acc = attempts.filter((a) => a.ok).length / attempts.length;
  if (!withSpeed) return Math.round(acc * 100);
  const pace = Math.min(1, PAR_MS / Math.max(mean(attempts.map((a) => a.ms)), 1));
  return Math.round(acc * 70 + acc * pace * 30);
}
