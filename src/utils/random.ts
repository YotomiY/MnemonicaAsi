export type Rng = () => number;
export type Order = "asc" | "desc" | "random" | "shuffle";

/** Seedable generator so tests are deterministic. */
export function mulberry32(seed: number): Rng {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const randInt = (min: number, max: number, rng: Rng = Math.random) =>
  min + Math.floor(rng() * (max - min + 1));

export function shuffle<T>(items: readonly T[], rng: Rng = Math.random): T[] {
  const a = [...items];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Weighted order without replacement (Efraimidis–Spirakis): heavy items tend to come first. */
function weightedShuffle<T>(items: readonly T[], weight: (t: T) => number, rng: Rng): T[] {
  return items
    .map((t) => ({ t, k: Math.pow(rng() || 1e-12, 1 / Math.max(weight(t), 1e-6)) }))
    .sort((a, b) => b.k - a.k)
    .map((x) => x.t);
}

function weightedPick<T>(items: readonly T[], weight: (t: T) => number, rng: Rng): T {
  const w = items.map((t) => Math.max(weight(t), 0));
  let r = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < items.length; i++) if ((r -= w[i]) < 0) return items[i];
  return items[items.length - 1];
}

/**
 * Draws `count` items from the pool (given in ascending order).
 *  asc / desc – in order, starting over when the pool is exhausted
 *  random     – independent draws, repeats allowed
 *  shuffle    – no repeats until the whole pool has been used, and no
 *               back-to-back repeat where two passes meet
 */
export function drawFromPool<T>(
  pool: readonly T[],
  count: number,
  order: Order,
  rng: Rng = Math.random,
  weight?: (t: T) => number,
): T[] {
  if (!pool.length) return [];
  if (order === "random") {
    return Array.from({ length: count }, () =>
      weight ? weightedPick(pool, weight, rng) : pool[Math.floor(rng() * pool.length)],
    );
  }
  const out: T[] = [];
  while (out.length < count) {
    let pass: T[];
    if (order === "asc") pass = [...pool];
    else if (order === "desc") pass = [...pool].reverse();
    else {
      pass = weight ? weightedShuffle(pool, weight, rng) : shuffle(pool, rng);
      if (out.length && pass.length > 1 && pass[0] === out[out.length - 1]) pass.push(pass.shift()!);
    }
    out.push(...pass);
  }
  return out.slice(0, count);
}
