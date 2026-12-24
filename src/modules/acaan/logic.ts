import type { AcaanOptions } from "@/data/settings";
import { cardAt } from "@/data/mnemonica";
import { selectPositions } from "@/utils/range";
import { drawFromPool, randInt, type Rng } from "@/utils/random";
import type { Kind, QuestionSpec } from "@/modules/training/types";

export const STAGE_KIND: Record<1 | 2 | 3, Kind> = { 1: "ac_position", 2: "ac_break", 3: "ac_handling" };

/** One inner array per exercise, holding its stages in order. */
export function acaanSpecs(
  stack: readonly string[],
  opts: Pick<AcaanOptions, "stages" | "order" | "include" | "exclude" | "numMin" | "numMax">,
  count: number,
  rng: Rng = Math.random,
): QuestionSpec[][] {
  const pool = selectPositions(opts.include, opts.exclude).values;
  const lo = Math.max(1, Math.min(opts.numMin, opts.numMax));
  const hi = Math.min(52, Math.max(opts.numMin, opts.numMax));
  const stages = [...opts.stages].sort();
  return drawFromPool(pool, count, opts.order === "sequential" ? "asc" : "shuffle", rng).map((pos) => {
    const num = randInt(lo, hi, rng);
    return stages.map((s) => ({ kind: STAGE_KIND[s], card: cardAt(stack, pos), num }));
  });
}
