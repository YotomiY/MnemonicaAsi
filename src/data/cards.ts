/** Card codes match the image file names in /public/cards: "AS", "10D", "KC"… */
export const SUITS = ["S", "H", "D", "C"] as const;
export const VALUES = ["A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"] as const;
export type Suit = (typeof SUITS)[number];
export type Value = (typeof VALUES)[number];

export const SUIT_SYMBOL: Record<Suit, string> = { S: "♠", H: "♥", D: "♦", C: "♣" };
export const SUIT_NAME: Record<Suit, [en: string, es: string]> = {
  S: ["Spades", "Picas"],
  H: ["Hearts", "Corazones"],
  D: ["Diamonds", "Diamantes"],
  C: ["Clubs", "Tréboles"],
};

export const STANDARD_CARDS: string[] = SUITS.flatMap((s) => VALUES.map((v) => v + s));

export function parseCard(code: string): { value: Value; suit: Suit } | null {
  const m = /^(A|[2-9]|10|J|Q|K)([SHDC])$/.exec(code);
  return m ? { value: m[1] as Value, suit: m[2] as Suit } : null;
}

export const isRed = (code: string) => /[HD]$/.test(code) && parseCard(code) !== null;

/** "10D" → "10♦". Special cards keep their own name ("Joker_2" → "Joker 2"). */
export function cardLabel(code: string): string {
  const c = parseCard(code);
  return c ? c.value + SUIT_SYMBOL[c.suit] : code.replace(/_/g, " ");
}

/** Free-text search: "10d", "10 of diamonds", "10♦", "K", "K de picas". */
export function matchesCard(code: string, query: string): boolean {
  const c = parseCard(code);
  const q = query.trim().toLowerCase().replace(/\s+/g, " ");
  if (!c || !q) return false;
  const v = c.value.toLowerCase();
  const names = SUIT_NAME[c.suit].map((n) => n.toLowerCase());
  const forms = [
    code.toLowerCase(),
    v + SUIT_SYMBOL[c.suit],
    ...names.flatMap((n) => [n, `${v} of ${n}`, `${v} de ${n}`, `${v} ${n}`]),
  ];
  return v === q || forms.some((f) => f === q || (q.length > 2 && f.startsWith(q)));
}
