import type { MnemonicaOptions } from "@/data/settings";
import { cardAt } from "@/data/mnemonica";
import { selectPositions } from "@/utils/range";
import { drawFromPool, randInt, type Rng } from "@/utils/random";
import type { Kind, QuestionSpec } from "@/modules/training/types";

/**
 * Specs for a Mnemonica session. `weight` (from past performance) makes weak
 * positions more likely; it has no effect on ascending or descending order.
 */
export function mnemonicaSpecs(
  stack: readonly string[],
  opts: Pick<MnemonicaOptions, "mode" | "direction" | "order" | "range" | "challenges" | "prioritize">,
  count: number,
  rng: Rng = Math.random,
  weight?: (pos: number) => number,
): QuestionSpec[] {
  const pool = selectPositions(opts.range).values;
  const positions = drawFromPool(pool, count, opts.order, rng, opts.prioritize ? weight : undefined);
  const kinds: Kind[] =
    opts.mode === "challenge"
      ? opts.challenges
      : opts.direction === "n2c" ? ["mn_num2card"]
      : opts.direction === "c2n" ? ["mn_card2num"]
      : ["mn_num2card", "mn_card2num"];
  if (!kinds.length) return [];
  return positions.map((pos) => {
    const kind = kinds[randInt(0, kinds.length - 1, rng)];
    const spec: QuestionSpec = { kind, card: cardAt(stack, pos) };
    if (kind === "mn_diff") {
      // The second card comes from the chosen range too, unless that is a single position.
      const others = (pool.length > 1 ? pool : stack.map((_, i) => i + 1)).filter((p) => p !== pos);
      spec.other = cardAt(stack, others[randInt(0, others.length - 1, rng)]);
    }
    return spec;
  });
}
