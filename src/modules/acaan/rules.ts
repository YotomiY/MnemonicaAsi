import type { AcaanConfig } from "@/data/acaan";
import { parseCard, SUITS, VALUES } from "@/data/cards";
import { positionOf } from "@/data/mnemonica";
import { compile, type Compiled, type Vars } from "@/utils/expression";

/** Names usable in break rules. Handling rules can also use `brk`. */
export const BREAK_VARS = ["pos", "num", "deck", "value", "suit", "red"] as const;
export const HANDLING_VARS = [...BREAK_VARS, "brk"] as const;

export interface AcaanSolution {
  /** Accepted break answers, best first; null = no rule covers this case. */
  breaks: number[] | null;
  handling: string[] | null;
  /** Note of the break rule that applied. */
  note?: string;
}
export interface AcaanEngine {
  breakReady: boolean;
  handlingReady: boolean;
  /** Problems that stop the rules compiling, e.g. a typo in a formula. */
  errors: string[];
  solve(stack: readonly string[], card: string, num: number): AcaanSolution;
}

const always: Compiled = () => 1;
const message = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Compiles a configuration. Never throws: problems are listed in `errors`. */
export function createEngine(config: AcaanConfig): AcaanEngine {
  const errors: string[] = [];
  const comp = (src: string, vars: readonly string[], where: string, blankIsAlways = false): Compiled | null => {
    if (blankIsAlways && !src.trim()) return always;
    try {
      return compile(src, vars);
    } catch (e) {
      errors.push(`${where}: ${message(e)}`);
      return null;
    }
  };

  const breakRules = config.breakRules.map((r, i) => {
    const at = `Break rule ${i + 1}`;
    const accept = r.accept.filter((a) => a.trim());
    if (!accept.length) errors.push(`${at}: no answer given`);
    return {
      when: comp(r.when, BREAK_VARS, `${at} condition`, true),
      accept: accept.map((a) => comp(a, BREAK_VARS, `${at} answer`)),
      note: r.note || undefined,
    };
  });
  const ids = new Set(config.handlingOptions.map((o) => o.id));
  if (ids.size !== config.handlingOptions.length) errors.push("Handling options: two options share an id");
  if (config.handlingOptions.some((o) => !o.label.trim())) errors.push("Handling options: an option has no text");
  const handlingRules = config.handlingRules.map((r, i) => {
    const at = `Handling rule ${i + 1}`;
    if (!r.accept.length) errors.push(`${at}: no option selected`);
    for (const id of r.accept) if (!ids.has(id)) errors.push(`${at}: unknown option "${id}"`);
    if (/\bbrk\b/i.test(r.when) && !config.breakRules.length) errors.push(`${at}: uses brk, but there are no break rules`);
    return { when: comp(r.when, HANDLING_VARS, `${at} condition`, true), accept: r.accept };
  });

  const ok = !errors.length;
  return {
    breakReady: ok && breakRules.length > 0,
    handlingReady: ok && handlingRules.length > 0 && config.handlingOptions.length > 1,
    errors,
    solve(stack, card, num) {
      if (!ok) return { breaks: null, handling: null };
      const c = parseCard(card);
      const vars: Vars = {
        pos: positionOf(stack, card),
        num,
        deck: 52,
        value: c ? VALUES.indexOf(c.value) + 1 : 0,
        suit: c ? SUITS.indexOf(c.suit) + 1 : 0,
        red: c && (c.suit === "H" || c.suit === "D") ? 1 : 0,
      };
      const br = breakRules.find((r) => r.when!(vars));
      const breaks = br ? [...new Set(br.accept.map((a) => a!(vars)))] : null;
      const hr = handlingRules.find((r) => r.when!({ ...vars, brk: breaks ? breaks[0] : NaN }));
      return { breaks, handling: hr ? hr.accept : null, note: br?.note };
    },
  };
}

export interface CoverageReport {
  errors: string[];
  checked: number;
  /** Up to 10 card/number pairs that have no usable answer. */
  problems: { card: string; pos: number; num: number; reason: string }[];
  problemCount: number;
  valid: boolean;
}

/** Runs every card against every number (2,704 cases) before rules may be published. */
export function checkCoverage(config: AcaanConfig, stack: readonly string[]): CoverageReport {
  const engine = createEngine(config);
  const report: CoverageReport = { errors: engine.errors, checked: 0, problems: [], problemCount: 0, valid: false };
  if (engine.errors.length) return report;
  const add = (card: string, pos: number, num: number, reason: string) => {
    report.problemCount++;
    if (report.problems.length < 10) report.problems.push({ card, pos, num, reason });
  };
  stack.forEach((card, i) => {
    for (let num = 1; num <= 52; num++) {
      report.checked++;
      const { breaks, handling } = engine.solve(stack, card, num);
      if (config.breakRules.length) {
        const bad = breaks?.find((b) => !Number.isInteger(b) || b < 0 || b > 52);
        if (!breaks) add(card, i + 1, num, "No break rule matches");
        else if (bad !== undefined) add(card, i + 1, num, `Break is ${bad}; it must be a whole number from 0 to 52`);
      }
      if (config.handlingRules.length && !handling) add(card, i + 1, num, "No handling rule matches");
    }
  });
  if (config.handlingRules.length && config.handlingOptions.length < 2) report.errors = ["Handling needs at least two options"];
  report.valid = !report.problemCount && !report.errors.length;
  return report;
}

/** Checks the shape of an imported file before it reaches the engine. */
export function parseAcaanImport(text: string, base: AcaanConfig): AcaanConfig {
  const j = JSON.parse(text);
  const str = (v: unknown) => (typeof v === "string" ? v : "");
  const list = (v: unknown, name: string): Record<string, unknown>[] => {
    if (v === undefined) return [];
    if (!Array.isArray(v) || v.some((x) => typeof x !== "object" || !x)) throw new Error(`"${name}" must be a list`);
    return v;
  };
  const rules = (v: unknown, name: string) =>
    list(v, name).map((r) => ({
      when: str(r.when),
      accept: Array.isArray(r.accept) ? r.accept.map(String) : [],
      note: str(r.note),
    }));
  const seconds = { ...base.challengeSeconds };
  for (const k of ["easy", "normal", "hard"] as const) {
    const n = Number(j.challengeSeconds?.[k]);
    if (n > 0) seconds[k] = n;
  }
  return {
    source: str(j.source),
    breakQuestion: str(j.breakQuestion),
    breakRules: rules(j.breakRules, "breakRules"),
    handlingQuestion: str(j.handlingQuestion),
    handlingOptions: list(j.handlingOptions, "handlingOptions").map((o) => ({ id: str(o.id), label: str(o.label) })),
    handlingRules: rules(j.handlingRules, "handlingRules"),
    challengeSeconds: seconds,
  };
}
