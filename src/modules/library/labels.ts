import type { Item, Kind, Ref } from "./model";

type Two = [string, string];
export const KIND: Record<Kind, { one: Two; many: Two; add: Two }> = {
  book: { one: ["Book", "Libro"], many: ["Books", "Libros"], add: ["New book", "Nuevo libro"] },
  routine: { one: ["Routine", "Rutina"], many: ["Routines", "Rutinas"], add: ["New routine", "Nueva rutina"] },
  trick: { one: ["Trick", "Juego"], many: ["Tricks", "Juegos"], add: ["New trick", "Nuevo juego"] },
  move: { one: ["Move", "Técnica"], many: ["Moves", "Técnicas"], add: ["New move", "Nueva técnica"] },
  author: { one: ["Author", "Autor"], many: ["Authors", "Autores"], add: ["New author", "Nuevo autor"] },
  note: { one: ["Note", "Nota"], many: ["Notes", "Notas"], add: ["New note", "Nueva nota"] },
};
export const SECTION: Record<string, Two> = {
  about: ["About", "Información"], notes: ["Notes", "Notas"], effect: ["What they see", "Qué ve el público"], setup: ["Before you start", "Preparación"],
  method: ["Method", "Método"], script: ["What you say", "Lo que dices"], after: ["Deck afterwards", "Cómo queda la baraja"], story: ["Story", "Historia"],
  audience: ["Best for", "Ideal para"], open: ["Your first words", "Tus primeras palabras"], ending: ["Ending", "Final"], body: ["Text", "Texto"],
};
export const LEVEL: Record<number, Two> = { 1: ["Easy", "Fácil"], 2: ["Medium", "Media"], 3: ["Hard", "Difícil"] };
export const STATUS: Record<string, Two> = {
  learning: ["Learning", "Aprendiendo"], ready: ["I can perform it", "Lo sé hacer"],
  toread: ["To read", "Por leer"], reading: ["Reading", "Leyendo"], read: ["Read", "Leído"],
};
export const statuses = (k: Kind) => (k === "book" ? ["toread", "reading", "read"] : k === "routine" || k === "trick" || k === "move" ? ["learning", "ready"] : []);

type L = (en: string, es: string) => string;
export function refText(L: L, ref: Ref, book: Item | undefined, short = false): string {
  const at = ref.label ? ref.label.replace(/^ch\. ?/, `${L("chapter", "capítulo")} `)
    : ref.page === undefined ? "" : short ? String(ref.page)
    : ref.to ? `${L("pages", "páginas")} ${ref.page}–${ref.to}` : `${L("page", "página")} ${ref.page}`;
  return short ? at : [book?.name ?? "?", at].filter(Boolean).join(", ");
}
export function readUrl(ref: Ref): string {
  const q = ref.page !== undefined ? `?page=${ref.page}` : ref.label ? `?label=${encodeURIComponent(ref.label)}` : "";
  return `/library/${encodeURIComponent(ref.book)}/read${q}`;
}
export const itemUrl = (id: string) => `/library/${encodeURIComponent(id)}`;
