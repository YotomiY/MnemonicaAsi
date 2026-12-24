import type { ModuleId } from "@/data/settings";
import { mean } from "@/modules/training/scoring";
import type { Attempt, Kind, QuestionSpec, TrainingSession } from "@/modules/training/types";
import { dayKey } from "@/utils/time";

/** Sessions shorter than this don't count towards personal bests. */
export const RECORD_MIN = 10;

export interface Summary {
  exercises: number;
  correct: number;
  incorrect: number;
  accuracy: number | null;
  avgMs: number | null;
  /** Fastest correct answer. */
  fastestMs: number | null;
  timeMs: number;
  sessions: number;
  bestAccuracy: number | null;
  bestAvgMs: number | null;
}

/** Splits a mixed session so each module only sees its own answers. */
export function sliceModule(sessions: TrainingSession[], module?: ModuleId): TrainingSession[] {
  if (!module) return sessions;
  return sessions.flatMap((s) => {
    if (s.module === module) return [s];
    const attempts = s.attempts.filter((a) => a.module === module);
    if (!attempts.length) return [];
    const correct = attempts.filter((a) => a.ok).length;
    const sum = attempts.reduce((t, a) => t + a.ms, 0);
    return [{ ...s, attempts, total: attempts.length, correct, avgMs: Math.round(sum / attempts.length), durationMs: sum }];
  });
}

/** Self-graded flashcards count for accuracy, not for speed records. */
const timed = (a: Attempt) => a.ok && a.given !== "known";

export function summarize(sessions: TrainingSession[]): Summary {
  const exercises = sessions.reduce((n, s) => n + s.total, 0);
  const correct = sessions.reduce((n, s) => n + s.correct, 0);
  const attempts = sessions.flatMap((s) => s.attempts);
  const fast = attempts.filter(timed).map((a) => a.ms);
  const long = sessions.filter((s) => s.total >= RECORD_MIN);
  const min = (xs: number[]) => (xs.length ? xs.reduce((a, b) => Math.min(a, b)) : null);
  return {
    exercises,
    correct,
    incorrect: exercises - correct,
    accuracy: exercises ? correct / exercises : null,
    avgMs: attempts.length ? mean(attempts.map((a) => a.ms)) : null,
    fastestMs: min(fast),
    timeMs: sessions.reduce((n, s) => n + s.durationMs, 0),
    sessions: sessions.length,
    bestAccuracy: long.length ? Math.max(...long.map((s) => s.correct / s.total)) : null,
    // A fast session only counts if most answers were right.
    bestAvgMs: min(long.filter((s) => s.correct / s.total >= 0.8).map((s) => s.avgMs)),
  };
}

export interface ItemStat {
  key: string;
  seen: number;
  missed: number;
  avgMs: number;
  errorRate: number;
}

export function itemStats(attempts: Attempt[], keyOf: (a: Attempt) => string | undefined): ItemStat[] {
  const m = new Map<string, { seen: number; missed: number; ms: number }>();
  for (const a of attempts) {
    const key = keyOf(a);
    if (key === undefined) continue;
    const e = m.get(key) ?? { seen: 0, missed: 0, ms: 0 };
    e.seen++;
    e.ms += a.ms;
    if (!a.ok) e.missed++;
    m.set(key, e);
  }
  return [...m].map(([key, e]) => ({
    key, seen: e.seen, missed: e.missed, avgMs: e.ms / e.seen, errorRate: e.missed / e.seen,
  }));
}

export const mostMissed = (s: ItemStat[], n = 8) =>
  s.filter((i) => i.missed).sort((a, b) => b.missed - a.missed || b.errorRate - a.errorRate).slice(0, n);
export const slowest = (s: ItemStat[], n = 8) => [...s].sort((a, b) => b.avgMs - a.avgMs).slice(0, n);

export interface DayPoint {
  day: string;
  exercises: number;
  accuracy: number;
  avgMs: number;
}
export function byDay(sessions: TrainingSession[]): DayPoint[] {
  const m = new Map<string, { n: number; ok: number; ms: number }>();
  for (const s of sessions) {
    if (!s.total) continue;
    const k = dayKey(s.startedAt);
    const e = m.get(k) ?? { n: 0, ok: 0, ms: 0 };
    e.n += s.total;
    e.ok += s.correct;
    e.ms += s.avgMs * s.total;
    m.set(k, e);
  }
  return [...m]
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([day, e]) => ({ day, exercises: e.n, accuracy: e.ok / e.n, avgMs: e.ms / e.n }));
}

/** Consecutive training days ending today (or yesterday, if today is still open). */
export function streak(sessions: TrainingSession[], now = new Date()): number {
  const days = new Set(sessions.map((s) => dayKey(s.startedAt)));
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12);
  if (!days.has(dayKey(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(dayKey(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

const specKey = (a: QuestionSpec) => [a.kind, a.card, a.other ?? "", a.num ?? ""].join("|");
const toSpec = ({ kind, card, other, num }: QuestionSpec): QuestionSpec => ({
  kind, ...(card && { card }), ...(other && { other }), ...(num && { num }),
});

/**
 * Questions whose latest answer was wrong, newest first. Answering one
 * correctly later removes it, so the review list shrinks as you improve.
 */
export function openMistakes(sessions: TrainingSession[], module?: ModuleId): QuestionSpec[] {
  const latest = new Map<string, { a: Attempt; order: number }>();
  let order = 0;
  for (const s of [...sessions].sort((x, y) => (x.startedAt < y.startedAt ? -1 : 1))) {
    for (const a of s.attempts) if (!module || a.module === module) latest.set(specKey(a), { a, order: order++ });
  }
  return [...latest.values()].filter((x) => !x.a.ok).sort((x, y) => y.order - x.order).map((x) => toSpec(x.a));
}

export interface Recommendation extends ItemStat {
  spec: QuestionSpec;
  need: number;
}
/** Bayesian-smoothed error rate plus a slowness term; higher = practise sooner. */
const need = (i: ItemStat, typicalMs: number) =>
  (i.missed + 0.5) / (i.seen + 2) + 0.25 * Math.min(2, Math.max(0, i.avgMs / Math.max(typicalMs, 1) - 1));

/** What to practise next, grouped by card and question type. */
export function recommend(sessions: TrainingSession[], module?: ModuleId, n = 8): Recommendation[] {
  const attempts = sessions.flatMap((s) => s.attempts).filter((a) => !module || a.module === module);
  const typical = new Map<Kind, number>();
  for (const k of new Set(attempts.map((a) => a.kind)))
    typical.set(k, mean(attempts.filter((a) => a.kind === k).map((a) => a.ms)));
  const latest = new Map<string, Attempt>();
  const key = (a: Attempt) => `${a.kind}|${a.card}`;
  for (const a of attempts) if (!latest.has(key(a)) || !a.ok) latest.set(key(a), a);
  return itemStats(attempts, key)
    .map((i) => {
      const a = latest.get(i.key)!;
      return { ...i, spec: toSpec(a), need: need(i, typical.get(a.kind)!) };
    })
    .filter((r) => r.missed > 0 || r.need > 0.35)
    .sort((a, b) => b.need - a.need)
    .slice(0, n);
}

/** Sampling weight per stack position; unseen positions get a middling weight. */
export function positionWeights(sessions: TrainingSession[]): (pos: number) => number {
  const attempts = sessions.flatMap((s) => s.attempts).filter((a) => a.module === "mnemonica");
  const typical = mean(attempts.map((a) => a.ms));
  const w = new Map(itemStats(attempts, (a) => a.pos?.toString()).map((i) => [Number(i.key), need(i, typical)]));
  return (pos) => w.get(pos) ?? 0.4;
}
