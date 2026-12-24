"use client";
import { useState } from "react";
import { PlayingCard } from "@/components/PlayingCard";
import { Button, cx, PageHeader, Panel, TextInput, Toggle } from "@/components/ui";
import { cardLabel, matchesCard } from "@/data/cards";
import { cardAt, positionDifference, wrap52 } from "@/data/mnemonica";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";

/** The whole stack: browse, search, compare two cards, or hide the faces to test yourself. */
export function ExplorerPage() {
  const L = useL();
  const { config: { mnemonica: stack } } = useApp();
  const [query, setQuery] = useState("");
  const [picked, setPicked] = useState<number[]>([]);
  const [hide, setHide] = useState(false);
  const [shown, setShown] = useState<Set<number>>(new Set());

  const q = query.trim();
  const hits = (pos: number) => !q || String(pos) === q || matchesCard(cardAt(stack, pos), q);
  const count = q ? stack.filter((_, i) => hits(i + 1)).length : 52;
  const tap = (pos: number) => {
    if (hide && !shown.has(pos)) return setShown(new Set(shown).add(pos));
    setPicked((p) => (p.includes(pos) ? p.filter((x) => x !== pos) : [...p.slice(-1), pos]));
  };
  const [a, b] = picked;
  const name = (p: number) => `${cardLabel(cardAt(stack, p))} (${p})`;

  return (
    <>
      <PageHeader title={L("Stack explorer", "Explorar la baraja")}>
        {L("Tap one card to see its neighbours, or two to compare their positions.", "Toca una carta para ver sus vecinas, o dos para comparar sus posiciones.")}
      </PageHeader>
      <div className="mb-5 grid items-start gap-5 md:grid-cols-2">
        <Panel>
          <TextInput type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label={L("Search", "Buscar")}
            placeholder={L("Card or position: KS, 10 of hearts, 27", "Carta o posición: KS, 10 de corazones, 27")} />
          {q && <p className="mt-2 text-sm text-muted" role="status">{count} {L("found", "encontradas")}</p>}
          <div className="mt-3"><Toggle label={L("Hide the cards and test yourself", "Ocultar las cartas para ponerte a prueba")} checked={hide} onChange={(v) => { setHide(v); setShown(new Set()); }} /></div>
          {hide && shown.size > 0 && <Button size="sm" onClick={() => setShown(new Set())}>{L("Hide all again", "Ocultar todas de nuevo")}</Button>}
        </Panel>
        <Panel>
          <div className="tnum min-h-24" aria-live="polite">
            {!a ? <p className="text-muted">{L("Nothing selected.", "Nada seleccionado.")}</p>
              : !b ? (
                <dl className="space-y-1.5">
                  <div className="text-xl font-semibold">{name(a)}</div>
                  <div><dt className="inline text-muted">{L("Before", "Antes")}: </dt><dd className="inline">{name(wrap52(a - 1))}</dd></div>
                  <div><dt className="inline text-muted">{L("After", "Después")}: </dt><dd className="inline">{name(wrap52(a + 1))}</dd></div>
                </dl>
              ) : (
                <dl className="space-y-1.5">
                  <div className="text-xl font-semibold">{name(a)} → {name(b)}</div>
                  <div><dt className="inline text-muted">{L("Forward", "Hacia delante")}: </dt><dd className="inline font-semibold">{positionDifference(a, b, "forward")}</dd></div>
                  <div><dt className="inline text-muted">{L("Backward", "Hacia atrás")}: </dt><dd className="inline font-semibold">{positionDifference(b, a, "forward")}</dd></div>
                </dl>
              )}
          </div>
        </Panel>
      </div>
      <ol className="grid grid-cols-5 gap-x-1 gap-y-3 min-[480px]:grid-cols-7 sm:gap-y-4 lg:grid-cols-10 xl:grid-cols-[repeat(13,minmax(0,1fr))]">
        {stack.map((card, i) => {
          const pos = i + 1;
          const covered = hide && !shown.has(pos);
          return (
            <li key={pos} className={cx("text-center transition-opacity", !hits(pos) && "opacity-15")}>
              <button type="button" aria-pressed={picked.includes(pos)} onClick={() => tap(pos)}
                aria-label={covered ? `${L("Position", "Posición")} ${pos}` : `${pos}: ${cardLabel(card)}`}
                className={cx("inline-flex flex-col items-center gap-1 rounded-xl p-1.5 transition hover:bg-raised", picked.includes(pos) && "bg-raised outline-2 outline-accent")}>
                <span className="tnum text-sm font-semibold">{pos}</span>
                <PlayingCard code={card} hidden={covered} className="text-[1.7rem]" />
              </button>
            </li>
          );
        })}
      </ol>
    </>
  );
}
