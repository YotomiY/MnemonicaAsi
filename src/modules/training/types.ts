import type { ModuleId } from "@/data/settings";

export type Kind =
  | "bf_identify"
  | "mn_num2card" | "mn_card2num" | "mn_next" | "mn_prev" | "mn_missing" | "mn_diff"
  | "ac_position" | "ac_break" | "ac_handling";

/** Text in both interface languages. */
export type Text = [en: string, es: string];

/** The minimum needed to rebuild a question later (mistake review). */
export interface QuestionSpec {
  kind: Kind;
  card?: string;
  /** Second card, for position differences. */
  other?: string;
  /** Spectator's number, for ACAAN. */
  num?: number;
}

export type AnswerInput =
  | { type: "card"; specials: { id: string; label: string }[] }
  | { type: "number"; min: number; max: number }
  | { type: "choice"; options: { id: string; label: string; card?: string }[] }
  | { type: "flash" };

export type Display =
  | { type: "back"; card: string; src: string[]; exposureMs: number }
  | { type: "card"; card: string }
  | { type: "number"; value: number }
  | { type: "pair"; a: string; b: string }
  | { type: "sequence"; items: { pos: number; card: string | null }[] }
  | { type: "acaan"; card: string | null; num: number; pos: number | null };

export interface Question extends QuestionSpec {
  id: string;
  module: ModuleId;
  prompt: Text;
  display: Display;
  input: AnswerInput;
  /** Accepted answers in canonical form; the first is shown as the solution. */
  accepted: string[];
  /** The solution as a person reads it. */
  solution: string;
  /** Explains a solution with more than one answer. */
  note?: string;
  /** Stack position the question is about, for per-position statistics. */
  pos?: number;
  /** Questions sharing a group form one exercise (ACAAN stages). */
  group?: string;
  stage?: 1 | 2 | 3;
}

/** One recorded answer. Stored as JSON, so keys are short but readable. */
export interface Attempt extends QuestionSpec {
  module: ModuleId;
  pos?: number;
  /** null = ran out of time. */
  given: string | null;
  expected: string;
  ok: boolean;
  ms: number;
  group?: string;
  stage?: 1 | 2 | 3;
}

export interface TrainingSession {
  id: string;
  /** "custom" holds questions from several modules. */
  module: ModuleId | "custom";
  mode: string;
  startedAt: string;
  durationMs: number;
  total: number;
  correct: number;
  avgMs: number;
  score: number;
  attempts: Attempt[];
}
