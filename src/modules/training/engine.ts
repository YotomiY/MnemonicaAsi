import type { Attempt, Question } from "./types";
import { isCorrect } from "./questions";

/**
 * State machine for a session. Pure: the runner measures time and passes it in.
 * The queue holds exercises; an exercise is one question, or the ACAAN stages.
 */
export interface RunRules {
  /** Show the solution after every question rather than after the exercise. */
  immediate: boolean;
  /** Limit per question, ms. 0 = none. */
  limitMs: number;
  /** Limit shared by all questions of an exercise, ms. 0 = none. */
  exerciseLimitMs: number;
  /** Put an exercise back at the end of the queue until it is right (max. 3 times). */
  retryWrong: boolean;
}

export interface RunState {
  queue: Question[][];
  /** Index of the current exercise and of the question within it. */
  e: number;
  q: number;
  phase: "question" | "feedback" | "exercise" | "done";
  attempts: Attempt[];
  /** Answers given in the current exercise. */
  current: Attempt[];
  retries: Record<string, number>;
}

export function startRun(queue: Question[][]): RunState {
  const filled = queue.filter((x) => x.length);
  return { queue: filled, e: 0, q: 0, phase: filled.length ? "question" : "done", attempts: [], current: [], retries: {} };
}

export const currentQuestion = (s: RunState): Question => s.queue[s.e][s.q];

/** Time left for the current question, or null when there is no limit. */
export function timeLimit(s: RunState, r: RunRules): number | null {
  const spent = s.current.reduce((t, a) => t + a.ms, 0);
  const limits = [
    ...(r.limitMs ? [r.limitMs] : []),
    ...(r.exerciseLimitMs ? [Math.max(0, r.exerciseLimitMs - spent)] : []),
  ];
  return limits.length ? Math.min(...limits) : null;
}

function toAttempt(q: Question, given: string | null, ms: number): Attempt {
  return {
    kind: q.kind, module: q.module, given, ms: Math.round(ms),
    ok: given !== null && isCorrect(q, given), expected: q.accepted[0],
    ...(q.card && { card: q.card }), ...(q.other && { other: q.other }), ...(q.num && { num: q.num }),
    ...(q.pos && { pos: q.pos }), ...(q.stage && { stage: q.stage }), ...(q.group && { group: q.group }),
  };
}

/** Records an answer (already validated), or null when time ran out. */
export function answer(s: RunState, r: RunRules, given: string | null, ms: number): RunState {
  if (s.phase !== "question") return s;
  const exercise = s.queue[s.e];
  const limit = timeLimit(s, r);
  const added = [toAttempt(exercise[s.q], given, limit === null ? ms : Math.min(ms, limit))];
  let q = s.q;
  // When the shared exercise time is up, the remaining stages are missed as well.
  const spent = [...s.current, ...added].reduce((t, a) => t + a.ms, 0);
  if (given === null && r.exerciseLimitMs && spent >= r.exerciseLimitMs - 1) {
    while (q < exercise.length - 1) added.push(toAttempt(exercise[++q], null, 0));
  }
  const next: RunState = { ...s, q, attempts: [...s.attempts, ...added], current: [...s.current, ...added], phase: "feedback" };
  const last = q === exercise.length - 1;
  if (last && exercise.length > 1 && (!r.immediate || added.length > 1)) return { ...next, phase: "exercise" };
  return r.immediate || exercise.length === 1 ? next : advance(next, r);
}

/** Moves on from feedback or an exercise summary. */
export function advance(s: RunState, r: RunRules): RunState {
  if (s.phase === "question" || s.phase === "done") return s;
  const exercise = s.queue[s.e];
  if (s.phase === "feedback") {
    if (s.q < exercise.length - 1) return { ...s, q: s.q + 1, phase: "question" };
    if (exercise.length > 1) return { ...s, phase: "exercise" };
  }
  let { queue, retries } = s;
  const id = exercise[0].id;
  if (r.retryWrong && s.current.some((a) => !a.ok) && (retries[id] ?? 0) < 3) {
    queue = [...queue, exercise];
    retries = { ...retries, [id]: (retries[id] ?? 0) + 1 };
  }
  const base = { ...s, queue, retries, current: [], q: 0 };
  return s.e + 1 < queue.length ? { ...base, e: s.e + 1, phase: "question" } : { ...base, phase: "done" };
}
