import { describe, expect, it } from "vitest";
import { DEFAULT_ACAAN, pickText, type AcaanConfig } from "@/data/acaan";
import { DEFAULT_STACK } from "@/data/mnemonica";
import { checkCoverage, createEngine, parseAcaanImport } from "@/modules/acaan/rules";
import { acaanSpecs } from "@/modules/acaan/logic";

/** Arbitrary arithmetic for testing the engine. NOT the routine's method. */
const FAKE: AcaanConfig = {
  ...DEFAULT_ACAAN,
  breakRules: [
    { when: "pos == num", accept: ["0"] },
    { when: "", accept: ["mod(pos + num, 52)", "52 - mod(pos + num, 52)"] },
  ],
  handlingOptions: [{ id: "a", label: "A" }, { id: "b", label: "B" }],
  handlingRules: [{ when: "brk > 26", accept: ["a"] }, { when: "", accept: ["b"] }],
};

describe("ACAAN rules", () => {
  it("puts the named card at the named number in all 2704 cases", () => {
    const e = createEngine(DEFAULT_ACAAN);
    expect(checkCoverage(DEFAULT_ACAAN, DEFAULT_STACK)).toMatchObject({ valid: true, checked: 2704 });
    /** The shift: the top `b` cards go below. The slide card, 9D, then ends up at the bottom. */
    const shift = (b: number, slide = false) =>
      slide ? [...DEFAULT_STACK.slice(b, 51), ...DEFAULT_STACK.slice(0, b), DEFAULT_STACK[51]] : [...DEFAULT_STACK.slice(b), ...DEFAULT_STACK.slice(0, b)];
    for (const card of DEFAULT_STACK)
      for (let num = 1; num <= 52; num++) {
        const { breaks } = e.solve(DEFAULT_STACK, card, num);
        expect(shift(breaks!.at(-1)!)[num - 1]).toBe(card);
        if (breaks!.length === 2) expect(shift(breaks![0], true)[num - 1]).toBe(card);
      }
  });
  it.each([
    // The book's own examples, then an equal number, and the cases where the hands are open.
    ["5D", 17, [8], ["right"]], ["5D", 37, [40], ["left"]], ["7D", 41, [13, 14], ["right"]], ["9C", 11, [33], ["left"]],
    ["5D", 25, [0], ["none"]], ["4C", 27, [25, 26], ["right", "left"]], ["2C", 1, [26], ["right", "left"]], ["7D", 52, [3], ["right"]],
  ])("%s at %i", (card, num, breaks, handling) => {
    expect(createEngine(DEFAULT_ACAAN).solve(DEFAULT_STACK, card, num)).toMatchObject({ breaks, handling });
  });
  it("leaves out stages without rules", () => {
    const none = { ...DEFAULT_ACAAN, breakRules: [], handlingRules: [] };
    expect(createEngine(none)).toMatchObject({ breakReady: false, handlingReady: false, errors: [] });
  });
  it("uses the first matching rule and passes the break to handling", () => {
    const e = createEngine(FAKE);
    expect(e.solve(DEFAULT_STACK, "4C", 1)).toEqual({ breaks: [0], handling: ["b"] });
    expect(e.solve(DEFAULT_STACK, "4C", 30)).toEqual({ breaks: [31, 21], handling: ["a"] });
  });
  it("accepts a rule set that covers all 2704 cases", () => {
    expect(checkCoverage(FAKE, DEFAULT_STACK)).toMatchObject({ valid: true, checked: 2704, problemCount: 0 });
  });
  it("finds uncovered and out-of-range cases", () => {
    const gap = checkCoverage({ ...FAKE, breakRules: [{ when: "num > 1", accept: ["pos"] }] }, DEFAULT_STACK);
    expect(gap).toMatchObject({ valid: false, problemCount: 52 });
    expect(checkCoverage({ ...FAKE, breakRules: [{ when: "", accept: ["pos - 2"] }] }, DEFAULT_STACK).valid).toBe(false);
  });
  it("reports broken formulas and unknown options instead of throwing", () => {
    const e = createEngine({ ...FAKE, breakRules: [{ when: "", accept: ["pos +"] }], handlingRules: [{ when: "", accept: ["zzz"] }] });
    expect(e.errors).toHaveLength(2);
    expect(e.breakReady).toBe(false);
  });
  it("translates options", () => {
    expect([pickText("a | b", "en"), pickText("a | b", "es"), pickText("a", "es")]).toEqual(["a", "b", "a"]);
  });
  it("round-trips through import", () => {
    expect(parseAcaanImport(JSON.stringify(FAKE), DEFAULT_ACAAN)).toMatchObject({ handlingOptions: FAKE.handlingOptions });
    expect(() => parseAcaanImport('{"breakRules": 3}', DEFAULT_ACAAN)).toThrow();
  });
});

it("builds exercises with ordered stages, excluded positions and number limits", () => {
  const ex = acaanSpecs(DEFAULT_STACK, { stages: [3, 1], order: "sequential", include: "1-3", exclude: "2", numMin: 5, numMax: 6 }, 3);
  expect(ex.map((e) => e[0].card)).toEqual(["4C", "7D", "4C"]);
  expect(ex[0].map((s) => s.kind)).toEqual(["ac_position", "ac_handling"]);
  expect(ex.flat().every((s) => s.num === 5 || s.num === 6)).toBe(true);
});
