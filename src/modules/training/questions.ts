import type { ButterflyCard } from "@/data/config";
import type { Difficulty } from "@/data/acaan";
import { cardLabel, parseCard, STANDARD_CARDS } from "@/data/cards";
import { positionDifference, positionOf, wrap52, cardAt, type DiffMode } from "@/data/mnemonica";
import type { ModuleId } from "@/data/settings";
import { shuffle, type Rng } from "@/utils/random";
import type { AcaanEngine } from "@/modules/acaan/rules";
import { imageSources } from "@/modules/butterfly/logic";
import type { AnswerInput, Kind, Question, QuestionSpec, Text } from "./types";

export interface QuestionContext {
  stack: readonly string[];
  butterfly: ButterflyCard[];
  acaan: AcaanEngine;
  acaanText: { breakQuestion: string; handlingQuestion: string; options: { id: string; label: string }[] };
  difficulty: Difficulty;
  /** How Mnemonica questions are answered. */
  answerStyle: "typed" | "choice" | "flash";
  diffMode: DiffMode;
  rng: Rng;
}

export const moduleOf = (kind: Kind): ModuleId =>
  kind === "bf_identify" ? "butterfly" : kind.startsWith("mn_") ? "mnemonica" : "acaan";

export const KIND_LABEL: Record<Kind, Text> = {
  bf_identify: ["Identify the marked card", "Identificar la carta marcada"],
  mn_num2card: ["Number → card", "Número → carta"],
  mn_card2num: ["Card → number", "Carta → número"],
  mn_next: ["Next card", "Carta siguiente"],
  mn_prev: ["Previous card", "Carta anterior"],
  mn_missing: ["Missing card in a sequence", "Carta que falta en una secuencia"],
  mn_diff: ["Position difference", "Diferencia de posiciones"],
  ac_position: ["Stage 1 · Card position", "Fase 1 · Posición de la carta"],
  ac_break: ["Stage 2 · Break", "Fase 2 · Break"],
  ac_handling: ["Stage 3 · Handling", "Fase 3 · Manejo"],
};

/** How long a Butterfly back stays visible (0 = until answered). */
export const EXPOSURE_MS: Record<Difficulty, number> = { easy: 0, normal: 8000, hard: 2500 };

let seq = 0;
const nextId = () => `q${++seq}`;

/** Three wrong options. Hard picks near neighbours, easy picks anything. */
export function distractors(answer: number, difficulty: Difficulty, rng: Rng): number[] {
  const spread = { easy: 26, normal: 10, hard: 3 }[difficulty];
  const near = new Set<number>();
  for (let d = 1; d <= spread; d++) {
    near.add(wrap52(answer + d));
    near.add(wrap52(answer - d));
  }
  near.delete(answer);
  return shuffle([...near], rng).slice(0, 3);
}

function mnemonicaInput(kind: "card" | "number", pos: number, ctx: QuestionContext): AnswerInput {
  if (ctx.answerStyle === "flash") return { type: "flash" };
  if (ctx.answerStyle === "choice") {
    const opts = shuffle([pos, ...distractors(pos, ctx.difficulty, ctx.rng)], ctx.rng);
    return {
      type: "choice",
      options: opts.map((p) => {
        const card = cardAt(ctx.stack, p);
        return kind === "card" ? { id: card, label: cardLabel(card), card } : { id: String(p), label: String(p) };
      }),
    };
  }
  return kind === "card" ? { type: "card", specials: [] } : { type: "number", min: 1, max: 52 };
}

/**
 * Turns a spec into a full question. Returns null when it can no longer be
 * asked (card disabled, ACAAN rule not configured…), so old mistakes stay safe.
 */
export function buildQuestion(spec: QuestionSpec, ctx: QuestionContext): Question | null {
  const { kind, card, other, num } = spec;
  const { stack } = ctx;
  const base = { id: nextId(), module: moduleOf(kind), kind };
  if (!card) return null;

  if (kind === "bf_identify") {
    const c = ctx.butterfly.find((b) => b.id === card && b.enabled);
    if (!c) return null;
    return {
      ...base, card,
      prompt: ["Which card is this?", "¿Qué carta es?"],
      display: { type: "back", card, src: imageSources(c), exposureMs: EXPOSURE_MS[ctx.difficulty] },
      input: {
        type: "card",
        specials: ctx.butterfly.filter((b) => b.special && b.enabled).map((b) => ({ id: b.id, label: b.label })),
      },
      accepted: [card],
      solution: c.special ? c.label : cardLabel(card),
    };
  }

  const pos = positionOf(stack, card);
  if (!pos) return null;
  const asCard = (p: number) => {
    const c = cardAt(stack, p);
    return { accepted: [c], solution: cardLabel(c), input: mnemonicaInput("card", p, ctx) };
  };

  switch (kind) {
    case "mn_num2card":
      return {
        ...base, card, pos,
        prompt: ["Which card is at this position?", "¿Qué carta está en esta posición?"],
        display: { type: "number", value: pos }, ...asCard(pos),
      };
    case "mn_card2num":
      return {
        ...base, card, pos,
        prompt: ["What position is this card?", "¿En qué posición está esta carta?"],
        display: { type: "card", card }, accepted: [String(pos)], solution: String(pos),
        input: mnemonicaInput("number", pos, ctx),
      };
    case "mn_next":
      return {
        ...base, card, pos,
        prompt: ["Which card comes next? (52 leads back to 1)", "¿Qué carta va después? (tras la 52 vuelve la 1)"],
        display: { type: "card", card }, ...asCard(wrap52(pos + 1)),
      };
    case "mn_prev":
      return {
        ...base, card, pos,
        prompt: ["Which card comes before it? (before 1 is 52)", "¿Qué carta va antes? (antes de la 1 está la 52)"],
        display: { type: "card", card }, ...asCard(wrap52(pos - 1)),
      };
    case "mn_missing": {
      const items = [-2, -1, 0, 1, 2].map((d) => {
        const p = wrap52(pos + d);
        return { pos: p, card: d === 0 ? null : cardAt(stack, p) };
      });
      return {
        ...base, card, pos,
        prompt: ["Which card is missing?", "¿Qué carta falta?"],
        display: { type: "sequence", items }, ...asCard(pos),
      };
    }
    case "mn_diff": {
      if (!other || !positionOf(stack, other)) return null;
      const d = String(positionDifference(pos, positionOf(stack, other), ctx.diffMode));
      return {
        ...base, card, other, pos,
        prompt: ctx.diffMode === "forward"
          ? ["How many positions forward from the first card to the second? (wrap after 52)",
             "¿Cuántas posiciones hay hacia delante de la primera a la segunda? (tras la 52 sigue la 1)"]
          : ["How many positions apart are they?", "¿Cuántas posiciones las separan?"],
        display: { type: "pair", a: card, b: other }, accepted: [d], solution: d,
        input: ctx.answerStyle === "flash" ? { type: "flash" } : { type: "number", min: 0, max: 51 },
      };
    }
  }

  // ACAAN stages
  if (!num) return null;
  const display = (stage: 1 | 2 | 3) => ({
    type: "acaan" as const,
    // Easy repeats the position after stage 1; hard hides the card so it must be remembered.
    card: stage > 1 && ctx.difficulty === "hard" ? null : card,
    num,
    pos: stage > 1 && ctx.difficulty === "easy" ? pos : null,
  });
  if (kind === "ac_position") {
    return {
      ...base, card, num, pos, stage: 1,
      prompt: ["What is the position of this card in the Mnemonica stack?", "¿Cuál es la posición de esta carta en la Mnemónica?"],
      display: display(1), input: { type: "number", min: 1, max: 52 }, accepted: [String(pos)], solution: String(pos),
    };
  }
  const solved = ctx.acaan.solve(stack, card, num);
  if (kind === "ac_break") {
    if (!ctx.acaan.breakReady || !solved.breaks) return null;
    const q = ctx.acaanText.breakQuestion;
    return {
      ...base, card, num, pos, stage: 2,
      prompt: q ? [q, q] : ["Where must the break be obtained?", "¿Dónde hay que obtener la break?"],
      display: display(2), input: { type: "number", min: 0, max: 52 },
      accepted: solved.breaks.map(String), solution: solved.breaks.join(" / "), note: solved.note,
    };
  }
  if (!ctx.acaan.handlingReady || !solved.handling) return null;
  const q = ctx.acaanText.handlingQuestion;
  const label = (id: string) => ctx.acaanText.options.find((o) => o.id === id)?.label ?? id;
  return {
    ...base, card, num, pos, stage: 3,
    prompt: q ? [q, q] : ["How must the deck be taken?", "¿De qué manera hay que coger el mazo?"],
    display: display(3), input: { type: "choice", options: ctx.acaanText.options },
    accepted: solved.handling, solution: solved.handling.map(label).join(" / "),
  };
}

/** Rejects unusable input before anything is recorded. Returns the canonical answer or null. */
export function normalizeAnswer(input: AnswerInput, raw: string): string | null {
  const s = raw.trim();
  switch (input.type) {
    case "number": {
      if (!/^\d{1,2}$/.test(s)) return null;
      const n = Number(s);
      return n >= input.min && n <= input.max ? String(n) : null;
    }
    case "card":
      return STANDARD_CARDS.includes(s) || input.specials.some((x) => x.id === s) ? s : null;
    case "choice":
      return input.options.some((o) => o.id === s) ? s : null;
    case "flash":
      return s === "known" || s === "missed" ? s : null;
  }
}

export function isCorrect(q: Question, answer: string): boolean {
  return q.input.type === "flash" ? answer === "known" : q.accepted.includes(answer);
}

/** Human-readable form of a stored answer. */
export function answerLabel(answer: string | null, options?: { id: string; label: string }[]): string | null {
  if (answer === null) return null;
  return options?.find((o) => o.id === answer)?.label ?? (parseCard(answer) ? cardLabel(answer) : answer.replace(/_/g, " "));
}
