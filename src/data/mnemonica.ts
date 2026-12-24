import { STANDARD_CARDS } from "./cards";

/**
 * Juan Tamariz's Mnemonica stack, position 1 (top) to 52 (face).
 * tests/mnemonica.test.ts re-derives this order from a new deck by faro
 * shuffles, so an accidental edit here fails the test suite.
 */
export const DEFAULT_STACK: readonly string[] = [
  "4C", "2H", "7D", "3C", "4H", "6D", "AS", "5H", "9S", "2S", "QH", "3D", "QC",
  "8H", "6S", "5S", "9H", "KC", "2D", "JH", "3S", "8S", "6H", "10C", "5D", "KD",
  "2C", "3H", "8D", "5C", "KS", "JD", "8C", "10S", "KH", "JC", "7S", "10H", "AD",
  "4S", "7H", "4D", "AC", "9C", "JS", "QD", "7C", "QS", "10D", "6C", "AH", "9D",
];

export interface StackIssues {
  missing: string[];
  duplicated: string[];
  unknown: string[];
}

/** A stack is valid only when each of the 52 cards appears exactly once. */
export function validateStack(stack: readonly string[]): StackIssues & { valid: boolean } {
  const seen = new Map<string, number>();
  for (const c of stack) seen.set(c, (seen.get(c) ?? 0) + 1);
  const missing = STANDARD_CARDS.filter((c) => !seen.has(c));
  const duplicated = [...seen].filter(([c, n]) => n > 1 && STANDARD_CARDS.includes(c)).map(([c]) => c);
  const unknown = [...seen.keys()].filter((c) => !STANDARD_CARDS.includes(c));
  return {
    missing,
    duplicated,
    unknown,
    valid: stack.length === 52 && !missing.length && !duplicated.length && !unknown.length,
  };
}

export const cardAt = (stack: readonly string[], pos: number) => stack[pos - 1];
/** 1-based position, or 0 when the card is not in the stack. */
export const positionOf = (stack: readonly string[], card: string) => stack.indexOf(card) + 1;
/** Wraps any integer onto 1..52 — the stack is cyclic. */
export const wrap52 = (n: number) => ((((n - 1) % 52) + 52) % 52) + 1;

export type DiffMode = "forward" | "absolute";
/** forward: cards counted from a to b, wrapping past 52. absolute: |a − b|. */
export function positionDifference(a: number, b: number, mode: DiffMode): number {
  return mode === "absolute" ? Math.abs(a - b) : (b - a + 52) % 52;
}

/** Accepts JSON (array, or {stack:[…]}) or 52 codes separated by spaces, commas or lines. */
export function parseStackImport(text: string): string[] {
  const t = text.trim();
  let raw: unknown[];
  if (t.startsWith("[") || t.startsWith("{")) {
    const j = JSON.parse(t);
    raw = Array.isArray(j) ? j : j.stack;
    if (!Array.isArray(raw)) throw new Error("No stack array found");
  } else {
    raw = t.split(/[\s,;]+/).filter(Boolean);
  }
  return raw.map((c) => String(c).trim().toUpperCase());
}
