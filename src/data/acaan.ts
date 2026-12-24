/**
 * ACAAN configuration.
 *
 * ┌──────────────────────────────────────────────────────────────────────┐
 * │ PLACEHOLDER: the break rule and the handling rules are NOT included. │
 * │ The project brief says they must come from the original routine      │
 * │ instructions and must not be invented, and those instructions were   │
 * │ not supplied. Stage 1 works; stages 2 and 3 stay locked until the    │
 * │ rules are entered in Admin → ACAAN (or in DEFAULT_ACAAN below).      │
 * └──────────────────────────────────────────────────────────────────────┘
 * See docs/ACAAN_RULES.md for the format.
 */
export type Difficulty = "easy" | "normal" | "hard";

export interface BreakRule {
  /** Condition; empty = always. Rules are tried top to bottom, first match wins. */
  when: string;
  /** One expression per accepted answer; the first is shown as the solution. */
  accept: string[];
  note?: string;
}
export interface HandlingOption {
  id: string;
  label: string;
}
export interface HandlingRule {
  when: string;
  /** Ids of accepted options; the first is shown as the solution. */
  accept: string[];
  note?: string;
}
export interface AcaanConfig {
  /** Where the rules came from (book, page, video…). */
  source: string;
  breakQuestion: string;
  breakRules: BreakRule[];
  handlingQuestion: string;
  handlingOptions: HandlingOption[];
  handlingRules: HandlingRule[];
  /** Seconds allowed for a whole exercise in Challenge mode, by difficulty. */
  challengeSeconds: Record<Difficulty, number>;
}

export const DEFAULT_ACAAN: AcaanConfig = {
  source: "",
  breakQuestion: "",
  breakRules: [],
  handlingQuestion: "",
  handlingOptions: [],
  handlingRules: [],
  challengeSeconds: { easy: 45, normal: 25, hard: 12 },
};
