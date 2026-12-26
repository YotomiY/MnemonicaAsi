/**
 * The repertoire: books, routines, tricks, moves, authors and notes.
 * The iPhone app reads and writes the same JSON (ios/MagicTrainer/Core/Library.swift).
 */
export const KINDS = ["book", "routine", "trick", "move", "author", "note"] as const;
export type Kind = (typeof KINDS)[number];

/** A place in a book. `page` is the number printed on the page; `label` names a chapter instead. */
export interface Ref { book: string; page?: number; to?: number; label?: string }
export interface BookNote { id: string; page?: number; text: string }
export interface Chapter { title: string; sheet: number }
/** One trick inside a routine. `link` is what happens or is said on the way to the next one. */
export interface Step { trick: string; act?: string; link?: string }

export interface Item {
  id: string;
  kind: Kind;
  name: string;
  /** ISO time. When two copies meet, the newer one stays. */
  updatedAt: string;
  /** Long texts by section, see SECTIONS. */
  text?: Record<string, string>;
  authors?: string[];
  tags?: string[];
  refs?: Ref[];
  status?: string;
  url?: string;
  // Books
  code?: string;
  year?: string;
  publisher?: string;
  /** Sheets in the PDF. */
  pages?: number;
  /** Printed page p is on sheet floor(p / perSheet) + offset. Missing = not known yet. */
  offset?: number;
  perSheet?: 1 | 2;
  contents?: Chapter[];
  marks?: BookNote[];
  /** Small picture of the first page, as a data URL. */
  cover?: string;
  /** Also stored in the account, not only on this device. Never exported. */
  online?: boolean;
  // Tricks and routines
  minutes?: number;
  level?: 1 | 2 | 3;
  deck?: string;
  steps?: Step[];
  // Moves: other ways the texts name it, so they can link to it.
  aliases?: string[];
}

/** Sections of each kind, in reading order. */
export const SECTIONS: Record<Kind, string[]> = {
  book: ["about"],
  routine: ["story", "audience", "setup", "open", "ending", "notes"],
  trick: ["effect", "setup", "method", "script", "after", "notes"],
  move: ["effect", "method", "notes"],
  author: ["about", "notes"],
  note: ["body"],
};
/** These describe themselves in one line, shown in lists. */
export const SUMMARY: Record<Kind, string> = { book: "about", routine: "story", trick: "effect", move: "effect", author: "about", note: "body" };

export const newId = () => crypto.randomUUID();
export const blank = (kind: Kind, over: Partial<Item> = {}): Item => ({ id: newId(), kind, name: "", updatedAt: new Date().toISOString(), ...over });

const FORMAT = "card-magic-library";
export function exportLibrary(items: Item[]): string {
  return JSON.stringify({ format: FORMAT, version: 1, items: items.map((i) => ({ ...i, online: undefined })) });
}

type Raw = Record<string, unknown>;
const str = (v: unknown) => (typeof v === "string" && v ? v : undefined);
const int = (v: unknown) => (typeof v === "number" && Number.isInteger(v) ? v : undefined);
const list = <T,>(v: unknown, f: (x: Raw) => T | null): T[] | undefined => {
  if (!Array.isArray(v)) return undefined;
  const r = v.filter((x) => x && typeof x === "object").map((x) => f(x as Raw)).filter((x): x is T => x !== null);
  return r.length ? r : undefined;
};
const strings = (v: unknown) => {
  const r = Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && !!x) : [];
  return r.length ? r : undefined;
};
export const safeUrl = (v: unknown) => (typeof v === "string" && /^https?:\/\//i.test(v) ? v : undefined);

/** Keeps only what the app understands. null when it isn't an item at all. */
export function cleanItem(raw: unknown): Item | null {
  const r = raw as Raw | null;
  if (!r || typeof r !== "object" || !str(r.id) || !str(r.name) || !KINDS.includes(r.kind as Kind)) return null;
  const text = Object.fromEntries(Object.entries((r.text as Raw) ?? {}).filter(([, v]) => str(v))) as Record<string, string>;
  const time = Date.parse(String(r.updatedAt));
  const item: Item = {
    id: r.id as string, kind: r.kind as Kind, name: r.name as string,
    updatedAt: new Date(Number.isNaN(time) ? 0 : time).toISOString(),
    text: Object.keys(text).length ? text : undefined,
    authors: strings(r.authors), tags: strings(r.tags), aliases: strings(r.aliases),
    refs: list(r.refs, (x) => (str(x.book) ? { book: x.book as string, page: int(x.page), to: int(x.to), label: str(x.label) } : null)),
    status: str(r.status), url: safeUrl(r.url), code: str(r.code), year: str(r.year), publisher: str(r.publisher), deck: str(r.deck),
    pages: int(r.pages), offset: int(r.offset), perSheet: r.perSheet === 2 ? 2 : undefined, minutes: int(r.minutes),
    level: [1, 2, 3].includes(r.level as number) ? (r.level as 1) : undefined,
    contents: list(r.contents, (x) => (str(x.title) && int(x.sheet) ? { title: x.title as string, sheet: x.sheet as number } : null)),
    marks: list(r.marks, (x) => (str(x.id) && str(x.text) ? { id: x.id as string, page: int(x.page), text: x.text as string } : null)),
    steps: list(r.steps, (x) => (str(x.trick) ? { trick: x.trick as string, act: str(x.act), link: str(x.link) } : null)),
    cover: str(r.cover)?.startsWith("data:image/") ? (r.cover as string) : undefined,
    online: r.online === true || undefined,
  };
  return JSON.parse(JSON.stringify(item)) as Item;
}

export function parseLibrary(json: string): Item[] {
  const d = JSON.parse(json) as Raw;
  if (d?.format !== FORMAT || !Array.isArray(d.items)) throw new Error("not a library");
  return d.items.map(cleanItem).filter((x): x is Item => !!x).map((i) => { delete i.online; return i; });
}

/** What an import has to write: new items, and newer copies of known ones. */
export function mergeItems(incoming: Item[], current: Item[]): Item[] {
  const known = new Map(current.map((i) => [i.id, i]));
  return incoming.flatMap((i) => {
    const old = known.get(i.id);
    return !old ? [i] : i.updatedAt > old.updatedAt ? [{ ...i, online: old.online }] : [];
  });
}
