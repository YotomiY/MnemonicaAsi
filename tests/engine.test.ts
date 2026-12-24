import { describe, expect, it } from "vitest";
import { advance, answer, currentQuestion, startRun, timeLimit, type RunRules } from "@/modules/training/engine";
import type { Question } from "@/modules/training/types";
import { safeNext } from "@/utils/safeNext";

const q = (id: string, a: string, stage?: 1 | 2 | 3): Question => ({
  id, module: "acaan", kind: "ac_position", card: "AS", num: 4, prompt: ["", ""], display: { type: "number", value: 1 },
  input: { type: "number", min: 1, max: 52 }, accepted: [a], solution: a, stage });
const rules = (r: Partial<RunRules> = {}): RunRules => ({ immediate: true, limitMs: 0, exerciseLimitMs: 0, retryWrong: false, ...r });

describe("session engine", () => {
  it("goes question → feedback → next → done", () => {
    const r = rules();
    let s = startRun([[q("a", "1")], [q("b", "2")]]);
    s = answer(s, r, "1", 500);
    expect(s).toMatchObject({ phase: "feedback", attempts: [{ ok: true, ms: 500 }] });
    expect(answer(s, r, "1", 5)).toBe(s); // a second answer is ignored
    s = answer(advance(s, r), r, "9", 700);
    expect(s.attempts[1]).toMatchObject({ ok: false, given: "9", expected: "2" });
    expect(advance(s, r).phase).toBe("done");
  });
  it("shows an exercise summary after the last stage", () => {
    const r = rules();
    let s = startRun([[q("a", "1", 1), q("b", "2", 2)]]);
    s = advance(answer(s, r, "1", 10), r);
    expect(currentQuestion(s).id).toBe("b");
    s = advance(answer(s, r, "2", 10), r);
    expect(s.phase).toBe("exercise");
    expect(s.current).toHaveLength(2);
    expect(advance(s, r).phase).toBe("done");
  });
  it("holds feedback back until the exercise ends when asked", () => {
    const r = rules({ immediate: false });
    let s = startRun([[q("a", "1", 1), q("b", "2", 2)]]);
    s = answer(s, r, "9", 10);
    expect(s).toMatchObject({ phase: "question", q: 1 });
    expect(answer(s, r, "2", 10).phase).toBe("exercise");
  });
  it("shares one limit between stages and fails the rest when it runs out", () => {
    const r = rules({ exerciseLimitMs: 1000 });
    let s = startRun([[q("a", "1", 1), q("b", "2", 2), q("c", "3", 3)]]);
    expect(timeLimit(s, r)).toBe(1000);
    s = advance(answer(s, r, "1", 400), r);
    expect(timeLimit(s, r)).toBe(600);
    s = answer(s, r, null, 612);
    expect(s.phase).toBe("exercise");
    expect(s.attempts.map((a) => [a.given, a.ms])).toEqual([["1", 400], [null, 600], [null, 0]]);
  });
  it("brings wrong exercises back in accuracy mode, at most three times", () => {
    const r = rules({ retryWrong: true });
    let s = startRun([[q("a", "1")]]);
    let n = 0;
    while (s.phase !== "done") {
      s = advance(answer(s, r, "9", 1), r);
      n++;
    }
    expect(n).toBe(4);
    s = advance(answer(startRun([[q("a", "1")]]), r, "9", 1), r);
    expect(advance(answer(s, r, "1", 1), r).phase).toBe("done");
  });
  it("finishes at once with nothing to ask", () => expect(startRun([[], []]).phase).toBe("done"));
});

it("only redirects within the site", () => {
  expect(safeNext("/stats?x=1")).toBe("/stats?x=1");
  for (const bad of ["//evil.com", "/\\evil.com", "https://evil.com", "", null]) expect(safeNext(bad)).toBe("/dashboard");
});
