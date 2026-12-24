/**
 * ACAAN configuration. The built-in rules follow the instructions of the routine
 * (see `source`), and tests/acaan.test.ts checks them by shifting a real deck.
 * They can be changed in Admin → ACAAN; docs/ACAAN_RULES.md explains the format.
 */
export type Difficulty = "easy" | "normal" | "hard";

export interface BreakRule {
  /** Condition; empty = always. Rules are tried top to bottom, first match wins. */
  when: string;
  /** One expression per accepted answer; the first is shown as the solution. */
  accept: string[];
  /** Shown with the solution. Write "English | Español" to translate it. */
  note?: string;
}
export interface HandlingOption {
  id: string;
  /** "English | Español", or one text for both. */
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
  source: 'Asi Wind, Repertoire, "A.W.A.C.A.A.N.", pp. 20-27',
  breakQuestion: "",
  breakRules: [
    { when: "num == pos", accept: ["0"] },
    { when: "num < pos", accept: ["pos - num"] },
    // The slide card moves to the bottom, which costs one card here. The book describes
    // this as a low position with a high number; these are exactly the cases it affects.
    { when: "num - pos >= 26 and num < 52", accept: ["51 - (num - pos)", "52 - (num - pos)"], note: "First number with the slide card, second without it. | El primer número, con la carta deslizante; el segundo, sin ella." },
    { when: "", accept: ["52 - (num - pos)"] },
  ],
  handlingQuestion: "",
  handlingOptions: [
    { id: "right", label: "Box in the right hand, left hand takes the cards out | Caja en la mano derecha; la izquierda saca las cartas" },
    { id: "left", label: "Box goes to the left hand, right hand takes the cards out | La caja pasa a la izquierda; la derecha saca las cartas" },
    { id: "none", label: "No shift, take the cards out as they are | Sin salto; se sacan las cartas tal cual" },
  ],
  handlingRules: [
    { when: "num == pos", accept: ["none"] },
    // The book separates breaks below and above 26 and leaves 26 itself open.
    { when: "abs(pos - num) == 26", accept: ["right", "left"] },
    { when: "brk < 26", accept: ["right"] },
    { when: "", accept: ["left"] },
  ],
  challengeSeconds: { easy: 45, normal: 25, hard: 12 },
};

/** Picks a language from "English | Español". Text without the bar serves both. */
export const pickText = (text: string, lang: "en" | "es") => {
  const [en, es] = text.split(" | ");
  return lang === "es" && es ? es : en;
};
