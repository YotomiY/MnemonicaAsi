export interface RangeResult {
  values: number[];
  error: string | null;
}

/** Parses "1-10, 14, 27-52" into sorted unique positions. Empty input is an empty list. */
export function parseRanges(input: string, min = 1, max = 52): RangeResult {
  const out = new Set<number>();
  for (const part of input.split(/[,;]+/).map((p) => p.trim()).filter(Boolean)) {
    const m = /^(\d+)(?:\s*[-–]\s*(\d+))?$/.exec(part);
    if (!m) return { values: [], error: part };
    let a = Number(m[1]);
    let b = m[2] === undefined ? a : Number(m[2]);
    if (a > b) [a, b] = [b, a];
    if (a < min || b > max) return { values: [], error: part };
    for (let i = a; i <= b; i++) out.add(i);
  }
  return { values: [...out].sort((x, y) => x - y), error: null };
}

/** Positions selected by an include list minus an exclude list. */
export function selectPositions(include: string, exclude = ""): RangeResult {
  const inc = parseRanges(include);
  if (inc.error) return inc;
  const exc = parseRanges(exclude);
  if (exc.error) return exc;
  const drop = new Set(exc.values);
  return { values: inc.values.filter((v) => !drop.has(v)), error: null };
}

/** Inverse of parseRanges: [1,2,3,7] → "1-3, 7". */
export function formatRanges(values: number[]): string {
  const v = [...new Set(values)].sort((a, b) => a - b);
  const parts: string[] = [];
  for (let i = 0; i < v.length; ) {
    let j = i;
    while (v[j + 1] === v[j] + 1) j++;
    parts.push(i === j ? `${v[i]}` : `${v[i]}-${v[j]}`);
    i = j + 1;
  }
  return parts.join(", ");
}
