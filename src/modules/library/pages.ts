import { fold } from "./text";
import type { Item, Ref } from "./model";

/** The sheet of the PDF that shows a reference. null when the book's page numbers aren't set yet. */
export function sheetFor(book: Item, ref: Pick<Ref, "page" | "label">): number | null {
  const last = book.pages ?? Infinity;
  if (ref.page !== undefined) {
    if (book.offset === undefined) return null;
    return Math.min(last, Math.max(1, Math.floor(ref.page / (book.perSheet ?? 1)) + book.offset));
  }
  if (ref.label) {
    const plain = (s: string) => fold(s).replace(/chapter|capitulo|ch\.|cap\./g, " ch ").replace(/[^a-z0-9]+/g, " ").trim();
    const want = plain(ref.label);
    return book.contents?.find((c) => `${plain(c.title)} `.startsWith(`${want} `))?.sheet ?? null;
  }
  return 1;
}
/** Printed numbers on a sheet; empty before page 1 or when unknown. */
export function printedOn(book: Item, sheet: number): number[] {
  if (book.offset === undefined) return [];
  const per = book.perSheet ?? 1, first = (sheet - book.offset) * per;
  return (per === 2 ? [first, first + 1] : [first]).filter((n) => n >= 1);
}
export const offsetFrom = (sheet: number, printed: number, perSheet: number) => sheet - Math.floor(printed / perSheet);

/** The first and last lines of a sheet, and its label when the PDF has one. */
export interface Sample { sheet: number; lines: string[]; label?: string }
/**
 * Works out how far printed page numbers are from sheet numbers. Each sheet votes with the numbers
 * at the edges of its outer lines, so years and card values lose. undefined unless it is clear.
 */
export function guessOffset(samples: Sample[], perSheet: 1 | 2): number | undefined {
  const count = (votes: Set<number>[]) => {
    const n = new Map<number, number>();
    for (const v of votes) for (const o of v) n.set(o, (n.get(o) ?? 0) + 1);
    const [a, b] = [...n].sort((x, y) => y[1] - x[1]);
    return a && a[1] >= 3 && a[1] >= votes.length * 0.4 && a[1] >= 2 * (b?.[1] ?? 0) ? a[0] : undefined;
  };
  const printed = samples.map(({ sheet, lines }) => new Set(lines.flatMap((l) => {
    const m = [/^\W*(\d{1,4})(?!\S)/.exec(l), /(?<!\S)(\d{1,4})\W*$/.exec(l)];
    return m.flatMap((x) => (x && +x[1] > 0 && +x[1] < 2000 ? [offsetFrom(sheet, +x[1], perSheet)] : []));
  }))).filter((v) => v.size);
  const found = count(printed);
  if (found !== undefined || perSheet === 2) return found;
  // Labels that only repeat the sheet number say nothing about the book.
  const labels = samples.filter((s) => /^\d+$/.test(s.label ?? "") && +s.label! !== s.sheet);
  return count(labels.map((s) => new Set([s.sheet - +s.label!])));
}
/** Sheets worth reading for a guess: spread out, away from the covers. */
export function sampleSheets(count: number, most = 24): number[] {
  const from = Math.min(count, Math.ceil(count * 0.08) + 1), to = Math.max(from, Math.floor(count * 0.92));
  const n = Math.min(most, to - from + 1);
  return [...new Set(Array.from({ length: n }, (_, i) => Math.round(from + ((to - from) * i) / Math.max(1, n - 1))))];
}

export function titleFromFile(name: string): string {
  return name.replace(/\.pdf$/i, "").replace(/[_+]+/g, " ").replace(/\s+/g, " ").trim();
}
/** PDF programs often leave the name of the source file as the title. */
export function usefulTitle(t: string | undefined): string | undefined {
  const s = t?.trim() ?? "";
  return s.length > 2 && !/^(untitled|microsoft|document|scan|sin t[ií]tulo)|\.(docx?|indd|pdf|qxd|tiff?|jpe?g)$/i.test(s) ? s : undefined;
}
const words = (s: string) => fold(s).split(/[^a-z0-9]+/).filter((w) => w && !["the", "vol", "volume", "volumen", "de", "el", "la"].includes(w)).map((w) => w.replace(/^0+(?=\d)/, ""));
/**
 * The book a PDF belongs to: every word of its title is in the file name or the PDF's own title.
 * Otherwise the only book without a file that has exactly as many sheets.
 */
export function matchBook(file: { name: string; title?: string; pages: number }, books: Item[], taken: (id: string) => boolean): Item | undefined {
  const hits = books.filter((b) => [file.name.replace(/\.pdf$/i, ""), file.title ?? ""].some((s) => {
    const have = words(s), want = words(b.name);
    return want.length > 0 && want.every((w) => have.includes(w));
  })).sort((a, b) => words(b.name).length - words(a.name).length);
  if (hits.length && words(hits[0].name).length > (hits[1] ? words(hits[1].name).length : 0)) return hits[0];
  const same = books.filter((b) => b.pages === file.pages && !taken(b.id));
  return same.length === 1 ? same[0] : undefined;
}

export const validCode = (c: string) => /^[A-Z][A-Z0-9]{1,5}$/.test(c);
/** "Card College 2" → CC2, "Sonata" → SO. Never one that is in use. */
export function suggestCode(title: string, used: Iterable<string>): string {
  const taken = new Set(used), w = words(title.split(/[:(]/)[0]);
  const letters = w.filter((x) => !/^\d/.test(x)), number = w.find((x) => /^\d{1,2}$/.test(x)) ?? "";
  const base = ((letters.length > 1 ? letters.map((x) => x[0]).join("").slice(0, 4) : (letters[0] ?? "BK").slice(0, 2)) + number).toUpperCase();
  const root = validCode(base) ? base : "BK";
  if (!taken.has(root)) return root;
  for (let i = 2; ; i++) if (!taken.has(`${root.slice(0, 4)}${i}`)) return `${root.slice(0, 4)}${i}`;
}

/** What a PDF says about itself. */
export interface FileInfo { pages: number; perSheet: 1 | 2; offset?: number; contents: { title: string; sheet: number }[]; cover?: string }
/**
 * A book after its PDF is chosen. Page numbers found in the file win; known ones stay
 * when the file has the expected length, and are forgotten when it is another edition.
 */
export function applyFile(book: Item, info: FileInfo): Item {
  const same = book.pages === undefined || book.pages === info.pages;
  const numbers = info.offset !== undefined ? { offset: info.offset, perSheet: info.perSheet }
    : same && book.offset !== undefined ? { offset: book.offset, perSheet: book.perSheet } : { offset: undefined, perSheet: info.perSheet };
  return {
    ...book, pages: info.pages, offset: numbers.offset, perSheet: numbers.perSheet === 2 ? 2 : undefined,
    contents: info.contents.length ? info.contents : book.contents, cover: info.cover ?? book.cover,
  };
}
export const splitNames = (s: string) => s.split(/\s*(?:;|&|\sand\s|\sy\s)\s*/).map((n) => n.trim()).filter((n) => n && !/^(anonymous|unknown|an[oó]nimo|desconocido|user|admin\w*)$/i.test(n));
