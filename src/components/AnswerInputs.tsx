"use client";
import { Delete } from "lucide-react";
import { useState } from "react";
import { SUIT_NAME, SUIT_SYMBOL, SUITS, VALUES, type Suit, type Value } from "@/data/cards";
import type { AnswerInput } from "@/modules/training/types";
import { keepFocus, useKeys } from "@/hooks/useKeys";
import { useL } from "@/hooks/useLang";
import { PlayingCard } from "./PlayingCard";
import { Button, cx } from "./ui";

type Of<T extends AnswerInput["type"]> = Extract<AnswerInput, { type: T }>;
interface Props<T extends AnswerInput["type"]> {
  input: Of<T>;
  onSubmit(raw: string): void;
}
const keyClass = (on = false) =>
  cx("grid min-h-12 place-items-center rounded-xl text-lg font-semibold transition active:scale-95",
    on ? "bg-accent text-accent-ink" : "bg-raised hover:bg-line");

/** Value + suit. Keys: A 2–9, 1 or 0 = ten, J Q K · S H D C · Enter. */
export function CardInput({ input, onSubmit, autoSubmit }: Props<"card"> & { autoSubmit: boolean }) {
  const L = useL();
  const [value, setValue] = useState<Value | null>(null);
  const [suit, setSuit] = useState<Suit | null>(null);
  const [special, setSpecial] = useState<string | null>(null);
  const answer = special ?? (value && suit ? value + suit : null);

  const pick = (v: Value | null, s: Suit | null) => {
    setSpecial(null);
    setValue(v);
    setSuit(s);
    if (autoSubmit && v && s) onSubmit(v + s);
  };
  const pickSpecial = (id: string) => {
    setSpecial(id);
    setValue(null);
    setSuit(null);
    if (autoSubmit) onSubmit(id);
  };
  useKeys((key) => {
    const k = key.toUpperCase();
    if (k === "ENTER") {
      if (answer) onSubmit(answer);
      return true;
    }
    const v = k === "1" || k === "0" || k === "T" ? "10" : k;
    if ((VALUES as readonly string[]).includes(v)) pick(v as Value, suit);
    else if ((SUITS as readonly string[]).includes(k)) pick(value, k as Suit);
    else if (k === "BACKSPACE") { setSpecial(null); setValue(null); setSuit(null); }
    else return false;
    return true;
  });

  return (
    <div className="mx-auto w-full max-w-xl space-y-3">
      <div role="group" aria-label={L("Value", "Valor")} className="grid grid-cols-7 gap-1.5 sm:grid-cols-[repeat(13,minmax(0,1fr))]">
        {VALUES.map((v) => (
          <button key={v} type="button" {...keepFocus} aria-pressed={value === v} className={keyClass(value === v)} onClick={() => pick(v, suit)}>{v}</button>
        ))}
      </div>
      <div role="group" aria-label={L("Suit", "Palo")} className="grid grid-cols-4 gap-1.5">
        {SUITS.map((s) => (
          <button key={s} type="button" {...keepFocus} aria-label={L(SUIT_NAME[s])} aria-pressed={suit === s} className={cx(keyClass(suit === s), "text-2xl!")} onClick={() => pick(value, s)}>
            {SUIT_SYMBOL[s]}
          </button>
        ))}
      </div>
      {input.specials.length > 0 && (
        <div role="group" aria-label={L("Special cards", "Cartas especiales")} className="flex flex-wrap gap-1.5">
          {input.specials.map((x) => (
            <button key={x.id} type="button" {...keepFocus} aria-pressed={special === x.id} className={cx(keyClass(special === x.id), "flex-1 px-3 text-base")} onClick={() => pickSpecial(x.id)}>
              {x.label}
            </button>
          ))}
        </div>
      )}
      {!autoSubmit && (
        <Button variant="primary" size="lg" className="w-full" disabled={!answer} {...keepFocus} onClick={() => answer && onSubmit(answer)}>
          {L("Submit", "Responder")}
        </Button>
      )}
    </div>
  );
}

/** On-screen number pad; digits, Backspace and Enter also work. */
export function NumberPad({ input, onSubmit }: Props<"number">) {
  const L = useL();
  const [v, setV] = useState("");
  const press = (d: string) => setV((x) => (x.length < 2 ? x + d : x));
  const back = () => setV((x) => x.slice(0, -1));
  const submit = () => v && onSubmit(v);
  useKeys((key) => {
    if (/^\d$/.test(key)) press(key);
    else if (key === "Backspace") back();
    else if (key === "Enter") submit();
    else return false;
    return true;
  });
  return (
    <div className="mx-auto w-full max-w-xs space-y-3">
      <div aria-live="polite" aria-label={L("Your answer", "Tu respuesta")} className="tnum flex h-16 items-center justify-center rounded-xl border border-line text-4xl font-semibold">
        {v || <span className="text-base font-normal text-muted">{input.min}–{input.max}</span>}
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
          <button key={d} type="button" {...keepFocus} className={keyClass()} onClick={() => press(d)}>{d}</button>
        ))}
        <button type="button" {...keepFocus} aria-label={L("Delete", "Borrar")} className={keyClass()} onClick={back}><Delete size={20} /></button>
        <button type="button" {...keepFocus} className={keyClass()} onClick={() => press("0")}>0</button>
        <button type="button" {...keepFocus} disabled={!v} className={cx(keyClass(true), "text-base disabled:opacity-40")} onClick={submit}>OK</button>
      </div>
    </div>
  );
}

/** Options answered with a click or the number keys. */
export function ChoiceInput({ input, onSubmit }: Props<"choice">) {
  useKeys((key) => {
    const o = input.options[Number(key) - 1];
    if (!o) return false;
    onSubmit(o.id);
    return true;
  });
  const cards = input.options.every((o) => o.card);
  return (
    <div className={cx("mx-auto grid w-full gap-2.5", cards ? "max-w-lg grid-cols-4" : "max-w-xl grid-cols-1 sm:grid-cols-2")}>
      {input.options.map((o, i) => (
        <button key={o.id} type="button" {...keepFocus} onClick={() => onSubmit(o.id)}
          className={cx("flex items-center gap-3 rounded-2xl bg-raised p-3 text-lg font-semibold transition hover:bg-line active:scale-95", cards ? "flex-col" : "text-left")}>
          {o.card ? <PlayingCard code={o.card} className="text-3xl sm:text-4xl" /> : <span className="order-2 flex-1">{o.label}</span>}
          <kbd className="tnum text-sm font-normal text-muted">{i + 1}</kbd>
        </button>
      ))}
    </div>
  );
}
