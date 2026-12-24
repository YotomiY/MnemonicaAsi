import type { AppConfig } from "@/data/config";
import { cardLabel } from "@/data/cards";
import { positionOf } from "@/data/mnemonica";
import type { ModuleId } from "@/data/settings";
import { KIND_LABEL } from "@/modules/training/questions";
import type { QuestionSpec, Text } from "@/modules/training/types";

export const MODULE_LABEL: Record<ModuleId | "custom", Text> = {
  butterfly: ["Butterfly", "Butterfly"],
  mnemonica: ["Mnemonica", "Mnemónica"],
  acaan: ["ACAAN", "ACAAN"],
  custom: ["Custom", "A medida"],
};
export const MODE_LABEL: Record<string, Text> = {
  identify: ["Identification", "Identificación"],
  flashcard: ["Flashcards", "Tarjetas"],
  choice: ["Multiple choice", "Opción múltiple"],
  typed: ["Active recall", "Recuerdo activo"],
  timed: ["Timed recall", "Contrarreloj"],
  challenge: ["Challenge", "Desafío"],
  practice: ["Practice", "Práctica"],
  speed: ["Speed", "Velocidad"],
  accuracy: ["Accuracy", "Precisión"],
  review: ["Mistake review", "Repaso de errores"],
  custom: ["Custom session", "Sesión a medida"],
};

export const itemLabel = (code: string, config: AppConfig) =>
  config.butterfly.find((c) => c.id === code && c.special)?.label ?? cardLabel(code);

/** Describes a question in a list: "Card → number: 4♣". */
export function specLabel(s: QuestionSpec, config: AppConfig): { type: Text; item: string } {
  const card = s.card ? itemLabel(s.card, config) : "";
  const item =
    s.kind === "mn_num2card" || s.kind === "mn_missing" ? String(positionOf(config.mnemonica, s.card!))
    : s.other ? `${card} → ${cardLabel(s.other)}`
    : s.num ? `${card} · ${s.num}`
    : card;
  return { type: KIND_LABEL[s.kind], item };
}
