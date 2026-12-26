import type { Item, Kind, Ref } from "./model";

/** Texts are light Markdown: "## Title", "1. step", "- point", "| a | b |", **bold**, _italic_. */
export interface ListItem { text: string; sub: string[] }
export type Block =
  | { t: "p"; text: string }
  | { t: "h"; text: string }
  | { t: "ol"; items: ListItem[] }
  | { t: "ul"; items: ListItem[] }
  | { t: "table"; rows: string[][] };

export function parseBlocks(source: string): Block[] {
  const out: Block[] = [];
  let open: Block | null = null;
  const start = (b: Block) => { out.push(b); open = b; };
  for (const raw of source.replace(/\r/g, "").split("\n")) {
    const line = raw.trim(), cur = open as Block | null;
    let m: RegExpExecArray | null;
    if (!line) { if (cur?.t === "p" || cur?.t === "table") open = null; continue; }
    if ((m = /^#{1,4}\s+(.+)$/.exec(line))) { start({ t: "h", text: m[1] }); open = null; }
    else if (line.length > 1 && line.startsWith("|") && line.endsWith("|")) {
      const row = line.slice(1, -1).split("|").map((c) => c.trim());
      if (row.every((c) => /^:?-{2,}:?$/.test(c))) continue;
      if (cur?.t === "table") cur.rows.push(row);
      else start({ t: "table", rows: [row] });
    } else if (/^\s{2,}[-*•]\s/.test(raw) && (cur?.t === "ol" || cur?.t === "ul")) cur.items.at(-1)!.sub.push(line.replace(/^[-*•]\s+/, ""));
    else if ((m = /^(\d+)[.)]\s+(.+)$/.exec(line))) {
      // A list that starts again at 1 is a new list.
      if (cur?.t === "ol" && m[1] !== "1") cur.items.push({ text: m[2], sub: [] });
      else start({ t: "ol", items: [{ text: m[2], sub: [] }] });
    } else if ((m = /^[-*•]\s+(.+)$/.exec(line))) {
      if (cur?.t === "ul") cur.items.push({ text: m[1], sub: [] });
      else start({ t: "ul", items: [{ text: m[1], sub: [] }] });
    } else if (cur?.t === "p") cur.text += `\n${line}`;
    else start({ t: "p", text: line });
  }
  return out;
}

export type Token = { bold?: boolean; italic?: boolean } & (
  | { t: "text"; text: string }
  /** `short`: the second page of "CC1 224 and 217", shown as the number alone. */
  | { t: "ref"; ref: Ref; short?: boolean }
  | { t: "item"; id: string; text: string }
  | { t: "url"; url: string });

export interface Mention { item: Item; ref: Ref }
export interface Library {
  items: Item[];
  byId: Map<string, Item>;
  /** Everything that points at a book, by printed page. */
  mentions: Map<string, Mention[]>;
  /** Everything else that uses an item: routines of a trick, works of an author, tricks with a move. */
  uses: Map<string, Item[]>;
  tokens(text: string, own?: string): Token[];
}

const quote = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
export const fold = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
const any = (l: string[]) => l.sort((a, b) => b.length - a.length).map(quote).join("|") || "(?!)";

export function createLibrary(items: Item[]): Library {
  const byId = new Map(items.map((i) => [i.id, i]));
  const byName = new Map(items.map((i) => [fold(i.name), i.id]));
  const codes = new Map(items.flatMap((i) => (i.kind === "book" && i.code ? [[i.code, i.id] as const] : [])));
  const moves = new Map(items.flatMap((i) => (i.kind === "move" ? [i.name, ...(i.aliases ?? [])].map((a) => [a.toLowerCase(), i.id] as const) : [])));
  const link = new RegExp(
    `\\[\\[(.+?)\\]\\]|(https?://[^\\s<>"]*[^\\s<>".,;:!?)])` +
    `|(?<![\\p{L}\\d])(${any([...codes.keys()])})(?: (\\d+)(?:(?: (?:to|a) |[-–])(\\d+)| (and|y|&) (\\d+))?| (ch\\. ?[\\dIVXLC]+))?(?![\\p{L}\\d])`, "gu");
  const term = new RegExp(`(?<![\\p{L}\\d])(${any([...moves.keys()])})(?![\\p{L}\\d])`, "giu");

  /** `own` is the item being read, which never links to itself. Each move is linked once per text. */
  const tokens = (text: string, own?: string): Token[] => {
    const seen = new Set<string | undefined>([own]);
    const split = (s: string, re: RegExp, hit: (m: RegExpMatchArray) => Token[] | null, rest: (s: string) => Token[]): Token[] => {
      const out: Token[] = [];
      let at = 0;
      for (const m of s.matchAll(re)) {
        const h = hit(m);
        if (!h) continue;
        out.push(...rest(s.slice(at, m.index)), ...h);
        at = m.index + m[0].length;
      }
      return [...out, ...rest(s.slice(at))];
    };
    const plain = (s: string): Token[] => (s ? [{ t: "text", text: s }] : []);
    const terms = (s: string) => split(s, term, (m) => {
      const id = moves.get(m[0].toLowerCase());
      if (!id || seen.has(id)) return null;
      seen.add(id);
      return [{ t: "item", id, text: m[0] }];
    }, plain);
    const links = (s: string) => split(s, link, (m) => {
      if (m[1]) { const id = byName.get(fold(m[1])); return id ? [{ t: "item", id, text: m[1] }] : null; }
      if (m[2]) return [{ t: "url", url: m[2] }];
      const book = codes.get(m[3])!;
      const first: Token = { t: "ref", ref: { book, ...(m[4] && { page: +m[4] }), ...(m[5] && { to: +m[5] }), ...(m[8] && { label: m[8] }) } };
      return m[7] ? [first, { t: "text", text: ` ${m[6]} ` }, { t: "ref", ref: { book, page: +m[7] }, short: true }] : [first];
    }, terms);
    const italic = (s: string) => split(s, /(?<![\p{L}\d_])_([^_\n]+)_(?![\p{L}\d_])/gu, (m) => links(m[1]).map((x) => ({ ...x, italic: true })), links);
    return split(text, /\*\*(.+?)\*\*/g, (m) => italic(m[1]).map((x) => ({ ...x, bold: true })), italic);
  };

  const mentions = new Map<string, Mention[]>();
  const uses = new Map<string, Item[]>();
  for (const item of items) {
    const refs = [...(item.refs ?? [])], used = new Set<string>([...(item.authors ?? []), ...(item.steps ?? []).map((s) => s.trick)]);
    for (const s of [...Object.values(item.text ?? {}), ...(item.marks ?? []).map((m) => m.text), ...(item.steps ?? []).flatMap((x) => x.link ?? [])])
      for (const t of tokens(s, item.id)) {
        if (t.t === "ref" && t.ref.book !== item.id) refs.push(t.ref);
        if (t.t === "item") used.add(t.id);
      }
    const once = new Set<string>();
    for (const ref of refs) {
      const key = `${ref.book}|${ref.page ?? ref.label ?? ""}`;
      if (once.has(key) || !byId.has(ref.book)) continue;
      once.add(key);
      mentions.set(ref.book, [...(mentions.get(ref.book) ?? []), { item, ref }]);
    }
    for (const id of used) if (byId.has(id)) uses.set(id, [...(uses.get(id) ?? []), item]);
  }
  for (const l of mentions.values()) l.sort((a, b) => (a.ref.page ?? 0) - (b.ref.page ?? 0));
  return { items, byId, mentions, uses, tokens };
}

/** Every word has to appear somewhere. Matches in the name come first. */
export function search(lib: Library, query: string, kind?: Kind): Item[] {
  const words = fold(query).split(/\s+/).filter(Boolean);
  const names = (ids?: string[]) => (ids ?? []).map((id) => lib.byId.get(id)?.name ?? "").join(" ");
  return lib.items
    .filter((i) => !kind || i.kind === kind)
    .map((i) => {
      const name = fold(`${i.name} ${i.code ?? ""}`);
      const all = words.length ? fold([name, names(i.authors), i.tags?.join(" "), i.aliases?.join(" "), i.deck, ...Object.values(i.text ?? {}), ...(i.marks ?? []).map((m) => m.text), names(i.steps?.map((s) => s.trick))].join(" ")) : "";
      return { i, rank: words.every((w) => name.includes(w)) ? 0 : words.every((w) => all.includes(w)) ? 1 : 2 };
    })
    .filter((x) => x.rank < 2)
    .sort((a, b) => a.rank - b.rank || a.i.name.localeCompare(b.i.name, undefined, { numeric: true }))
    .map((x) => x.i);
}

/** What "One step at a time" shows: each numbered step alone, other blocks whole. */
export interface Slide { part?: string; step?: number; of?: number; block: Block }
export function slides(method: string): Slide[] {
  const out: Slide[] = [];
  let part: string | undefined;
  for (const b of parseBlocks(method)) {
    if (b.t === "h") part = b.text;
    else if (b.t === "ol") b.items.forEach((x, i) => out.push({ part, step: i + 1, of: b.items.length, block: { t: "ul", items: [x] } }));
    else out.push({ part, block: b });
  }
  return out;
}
