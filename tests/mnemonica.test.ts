import { describe, expect, it } from "vitest";
import { STANDARD_CARDS, VALUES, matchesCard } from "@/data/cards";
import { DEFAULT_STACK, parseStackImport, positionDifference, positionOf, validateStack, wrap52 } from "@/data/mnemonica";
import { mnemonicaSpecs } from "@/modules/mnemonica/logic";
import { mulberry32 } from "@/utils/random";

/** New deck → four out-faros → reverse the top 26 → faro 18 cards → cut 9. */
function deriveMnemonica(): string[] {
  const up = (s: string) => VALUES.map((v) => v + s);
  const down = (s: string) => up(s).reverse();
  let deck = [...up("S"), ...up("H"), ...down("D"), ...down("C")];
  const weave = (a: string[], b: string[]) => a.flatMap((c, i) => [c, b[i]]);
  for (let i = 0; i < 4; i++) deck = weave(deck.slice(0, 26), deck.slice(26));
  deck = [...deck.slice(0, 26).reverse(), ...deck.slice(26)];
  deck = [...weave(deck.slice(0, 18), deck.slice(18, 36)), ...deck.slice(36)];
  return [...deck.slice(9), ...deck.slice(0, 9)];
}

describe("Mnemonica stack", () => {
  it("matches the order produced from a new deck by faro shuffles", () => {
    expect([...DEFAULT_STACK]).toEqual(deriveMnemonica());
  });
  it("contains each card exactly once", () => expect(validateStack(DEFAULT_STACK).valid).toBe(true));
  it("reports missing, duplicated and unknown cards", () => {
    const s = [...DEFAULT_STACK];
    s[0] = "2H";
    s[5] = "1X";
    const r = validateStack(s);
    expect(r).toMatchObject({ valid: false, missing: ["6D", "4C"], duplicated: ["2H"], unknown: ["1X"] });
  });
  it("imports JSON and plain lists", () => {
    expect(parseStackImport(JSON.stringify({ stack: DEFAULT_STACK }))).toEqual([...DEFAULT_STACK]);
    expect(parseStackImport(DEFAULT_STACK.join("\n").toLowerCase())).toEqual([...DEFAULT_STACK]);
  });
  it("wraps and measures differences", () => {
    expect([wrap52(53), wrap52(0), wrap52(52)]).toEqual([1, 52, 52]);
    expect(positionDifference(50, 3, "forward")).toBe(5);
    expect(positionDifference(3, 50, "forward")).toBe(47);
    expect(positionDifference(50, 3, "absolute")).toBe(47);
  });
  it("finds cards by code, symbol and name in both languages", () => {
    for (const q of ["10d", "10♦", "10 of diamonds", "10 de diamantes"])
      expect(STANDARD_CARDS.filter((c) => matchesCard(c, q))).toEqual(["10D"]);
    expect(STANDARD_CARDS.filter((c) => matchesCard(c, "k"))).toHaveLength(4);
  });
});

describe("Mnemonica sessions", () => {
  const base = { mode: "typed", direction: "n2c", order: "asc", range: "10-12", challenges: [], prioritize: false } as const;
  const positions = (o: object, n: number) =>
    mnemonicaSpecs(DEFAULT_STACK, { ...base, challenges: [], ...o }, n, mulberry32(1)).map((s) => positionOf(DEFAULT_STACK, s.card!));
  it("respects range and order", () => {
    expect(positions({}, 4)).toEqual([10, 11, 12, 10]);
    expect(positions({ order: "desc" }, 3)).toEqual([12, 11, 10]);
  });
  it("does not repeat before the range is exhausted", () => {
    const p = positions({ order: "shuffle", range: "1-52" }, 104);
    expect(new Set(p.slice(0, 52)).size).toBe(52);
    expect(new Set(p.slice(52)).size).toBe(52);
  });
  it("draws both cards of a difference from the range", () => {
    const s = mnemonicaSpecs(DEFAULT_STACK, { ...base, mode: "challenge", challenges: ["mn_diff"], range: "1-5" }, 50, mulberry32(2));
    expect(s.every((x) => x.other !== x.card && positionOf(DEFAULT_STACK, x.other!) <= 5)).toBe(true);
  });
});
