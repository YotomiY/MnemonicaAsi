import { describe, expect, it } from "vitest";
import { DEFAULT_CONFIG } from "@/data/config";
import { DEFAULT_ACAAN } from "@/data/acaan";
import { createEngine } from "@/modules/acaan/rules";
import { butterflySpecs, imageSources } from "@/modules/butterfly/logic";
import { buildQuestion, distractors, isCorrect, normalizeAnswer, type QuestionContext } from "@/modules/training/questions";
import { sessionScore } from "@/modules/training/scoring";
import { byDay, openMistakes, positionWeights, recommend, sliceModule, streak, summarize } from "@/modules/statistics/compute";
import type { Attempt, TrainingSession } from "@/modules/training/types";
import { mergeSettings, resolveOptions } from "@/data/settings";
import { mulberry32 } from "@/utils/random";

const ctx: QuestionContext = {
  stack: DEFAULT_CONFIG.mnemonica, butterfly: DEFAULT_CONFIG.butterfly, acaan: createEngine(DEFAULT_ACAAN),
  acaanText: { breakQuestion: "", handlingQuestion: "", options: [] },
  difficulty: "normal", answerStyle: "typed", diffMode: "forward", rng: mulberry32(5),
};

describe("questions", () => {
  it.each([
    [{ kind: "mn_num2card", card: "AS" }, "AS"], [{ kind: "mn_card2num", card: "AS" }, "7"],
    [{ kind: "mn_next", card: "9D" }, "4C"], [{ kind: "mn_prev", card: "4C" }, "9D"],
    [{ kind: "mn_missing", card: "AS" }, "AS"], [{ kind: "mn_diff", card: "9D", other: "2H" }, "2"],
    [{ kind: "ac_position", card: "9D", num: 3 }, "52"], [{ kind: "bf_identify", card: "Joker_2" }, "Joker_2"],
  ] as const)("%j → %s", (spec, answer) => expect(buildQuestion(spec, ctx)!.accepted).toEqual([answer]));

  it("skips ACAAN stages without rules", () => {
    const none = { ...ctx, acaan: createEngine({ ...DEFAULT_ACAAN, breakRules: [], handlingRules: [] }) };
    expect(buildQuestion({ kind: "ac_break", card: "AS", num: 5 }, ctx)!.accepted).toEqual(["2"]);
    expect(buildQuestion({ kind: "ac_break", card: "AS", num: 5 }, none)).toBeNull();
    expect(buildQuestion({ kind: "ac_handling", card: "AS", num: 5 }, none)).toBeNull();
  });
  it("offers four distinct choices including the answer", () => {
    for (const difficulty of ["easy", "normal", "hard"] as const) {
      const q = buildQuestion({ kind: "mn_num2card", card: "9D" }, { ...ctx, answerStyle: "choice", difficulty })!;
      const ids = q.input.type === "choice" ? q.input.options.map((o) => o.id) : [];
      expect(new Set(ids).size).toBe(4);
      expect(ids).toContain("9D");
    }
    expect(distractors(1, "hard", mulberry32(1)).every((p) => [2, 3, 4, 50, 51, 52].includes(p))).toBe(true);
  });
  it("validates input before it is recorded", () => {
    const num = { type: "number", min: 1, max: 52 } as const;
    expect(["07", "52", "0", "53", "x", ""].map((s) => normalizeAnswer(num, s))).toEqual(["7", "52", null, null, null, null]);
    expect(normalizeAnswer({ type: "card", specials: [] }, "Joker")).toBeNull();
  });
  it("marks answers", () => {
    const q = buildQuestion({ kind: "mn_card2num", card: "AS" }, ctx)!;
    expect([isCorrect(q, "7"), isCorrect(q, "8")]).toEqual([true, false]);
  });
});

it("draws Butterfly cards with or without specials and prefers uploads", () => {
  const all = DEFAULT_CONFIG.butterfly;
  expect(butterflySpecs(all, { order: "random", includeSpecials: false }, 52).some((s) => /Joker|Blank/.test(s.card!))).toBe(false);
  expect(new Set(butterflySpecs(all, { order: "random", includeSpecials: true }, 55).map((s) => s.card)).size).toBe(55);
  expect(imageSources({ ...all[9], imageUrl: "https://x/y" })).toEqual(["https://x/y", "/cards/10S.jpeg", "/10S.jpeg"]);
});

const at = (card: string, ok: boolean, ms = 1000, extra: Partial<Attempt> = {}): Attempt => ({
  kind: "mn_card2num", module: "mnemonica", card, pos: ctx.stack.indexOf(card) + 1, given: ok ? "1" : "2", expected: "1", ok, ms, ...extra });
const ses = (startedAt: string, attempts: Attempt[], module: TrainingSession["module"] = "mnemonica"): TrainingSession => ({
  id: startedAt, module, mode: "typed", startedAt, durationMs: attempts.reduce((n, a) => n + a.ms, 0), attempts,
  total: attempts.length, correct: attempts.filter((a) => a.ok).length, avgMs: 1000, score: 0 });

describe("statistics", () => {
  it("summarises and splits mixed sessions by module", () => {
    const mixed = ses("2026-01-01T12:00:00", [at("AS", true, 500), at("AS", false, 1500, { module: "butterfly", kind: "bf_identify" })], "custom");
    expect(summarize([mixed])).toMatchObject({ exercises: 2, correct: 1, accuracy: 0.5, avgMs: 1000, fastestMs: 500 });
    expect(summarize(sliceModule([mixed], "butterfly"))).toMatchObject({ exercises: 1, correct: 0, timeMs: 1500 });
    expect(summarize([])).toMatchObject({ accuracy: null, avgMs: null, fastestMs: null });
  });
  it("clears a mistake once it is answered correctly", () => {
    const a = ses("2026-01-01T12:00:00", [at("AS", false), at("4C", false)]);
    const b = ses("2026-01-02T12:00:00", [at("AS", true)]);
    expect(openMistakes([b, a]).map((m) => m.card)).toEqual(["4C"]);
  });
  it("counts streaks across today and yesterday", () => {
    const s = ["2026-02-27", "2026-02-28", "2026-03-01"].map((d) => ses(`${d}T12:00:00`, [at("AS", true)]));
    expect(streak(s, new Date("2026-03-01T20:00:00"))).toBe(3);
    expect(streak(s, new Date("2026-03-02T08:00:00"))).toBe(3);
    expect(streak(s, new Date("2026-03-03T08:00:00"))).toBe(0);
    expect(byDay(s)).toHaveLength(3);
  });
  it("recommends and weights weak cards", () => {
    const s = [ses("2026-01-01T12:00:00", [at("AS", false), at("AS", false), at("4C", true), at("4C", true), at("4C", true)])];
    expect(recommend(s)[0].spec.card).toBe("AS");
    const w = positionWeights(s);
    expect(w(7)).toBeGreaterThan(w(20));
    expect(w(20)).toBeGreaterThan(w(1));
  });
});

it("scores accuracy and pace", () => {
  expect(sessionScore([{ ok: true, ms: 9e9 }, { ok: false, ms: 1 }], false)).toBe(50);
  expect(sessionScore([{ ok: true, ms: 1000 }], true)).toBe(100);
  expect(sessionScore([{ ok: false, ms: 1 }], true)).toBe(0);
});

it("merges settings over defaults and lets modules override", () => {
  const s = mergeSettings({ sessionLength: 5 }, { acaan: { count: 3 }, theme: "light" });
  expect(s.acaan.stages).toEqual([1, 2, 3]);
  expect(resolveOptions(s, s.acaan).count).toBe(3);
  expect(resolveOptions(s, s.butterfly).count).toBe(5);
});
