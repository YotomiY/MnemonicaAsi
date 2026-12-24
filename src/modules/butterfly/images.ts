import type { ButterflyCard } from "@/data/config";
import { imageSources } from "./logic";

/** Source list → does any of them load? Kept for the visit; also warms the browser cache. */
const known = new Map<string, boolean>();

const loads = (src: string) =>
  new Promise<boolean>((resolve) => {
    const img = new Image();
    img.onload = () => resolve(true);
    img.onerror = () => resolve(false);
    img.src = src;
  });

export async function hasImage(card: ButterflyCard): Promise<boolean> {
  const sources = imageSources(card);
  const key = sources.join();
  if (!known.has(key)) {
    let ok = false;
    for (const s of sources) if ((ok = await loads(s))) break;
    known.set(key, ok);
  }
  return known.get(key)!;
}

/** Reports the ids that have an image, as they are found and once at the end. */
export async function probeImages(cards: ButterflyCard[], report: (ids: string[], done: boolean) => void) {
  const ids: string[] = [];
  await Promise.all(cards.map(async (c) => {
    if (await hasImage(c)) {
      ids.push(c.id);
      report(ids, false);
    }
  }));
  report(ids, true);
}
