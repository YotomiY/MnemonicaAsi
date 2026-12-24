import type { ButterflyCard } from "@/data/config";
import type { ButterflyOptions } from "@/data/settings";
import { drawFromPool, type Rng } from "@/utils/random";
import type { QuestionSpec } from "@/modules/training/types";

/** Places to look for a card back, in order: admin upload, /public/cards, /public. */
export function imageSources(c: ButterflyCard): string[] {
  const file = `${encodeURIComponent(c.id)}.jpeg`;
  return [...(c.imageUrl ? [c.imageUrl] : []), `/cards/${file}`, `/${file}`];
}

export function butterflySpecs(
  cards: ButterflyCard[],
  opts: Pick<ButterflyOptions, "order" | "includeSpecials">,
  count: number,
  rng: Rng = Math.random,
): QuestionSpec[] {
  const pool = cards.filter((c) => c.enabled && (opts.includeSpecials || !c.special)).map((c) => c.id);
  return drawFromPool(pool, count, opts.order === "sequential" ? "asc" : "shuffle", rng).map((card) => ({
    kind: "bf_identify",
    card,
  }));
}
