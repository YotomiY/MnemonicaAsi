"use client";
import { useState } from "react";
import { Button, Field, inputClass, Notice, Panel } from "@/components/ui";
import { cardLabel, STANDARD_CARDS } from "@/data/cards";
import { DEFAULT_STACK, parseStackImport, validateStack } from "@/data/mnemonica";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { download } from "@/utils/export";
import { useSave } from "./useSave";

export function StackAdmin() {
  const L = useL();
  const { config, saveConfig } = useApp();
  const { busy, result, run } = useSave();
  const [draft, setDraft] = useState(config.mnemonica);
  const [text, setText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);
  const check = validateStack(draft);
  const dirty = draft.join() !== config.mnemonica.join();
  const isDefault = draft.join() === DEFAULT_STACK.join();
  const list = (c: string[]) => c.map(cardLabel).join(", ");

  /** Moving a card swaps it with the one already there, so none is lost or doubled. */
  const place = (i: number, card: string) => {
    const next = [...draft];
    const j = next.indexOf(card);
    if (j >= 0) next[j] = next[i];
    next[i] = card;
    setDraft(next);
  };

  return (
    <div className="space-y-5">
      <Panel title={L("Stack order", "Orden de la baraja")}
        action={
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => download("mnemonica-stack.json", JSON.stringify({ stack: draft }, null, 2), "application/json")}>{L("Export", "Exportar")}</Button>
            <Button size="sm" disabled={isDefault} onClick={() => setDraft([...DEFAULT_STACK])}>{L("Load the original order", "Cargar el orden original")}</Button>
            <Button size="sm" disabled={!dirty} onClick={() => setDraft(config.mnemonica)}>{L("Discard changes", "Descartar cambios")}</Button>
            <Button size="sm" variant="primary" disabled={busy || !dirty || !check.valid} onClick={() => run(() => saveConfig("mnemonica", draft))}>{L("Save", "Guardar")}</Button>
          </div>
        }>
        <div className="mb-5 space-y-3" role="status">
          {result && <Notice tone={result.ok ? "good" : "bad"}>{result.text}</Notice>}
          {check.valid
            ? <Notice tone="good">{L("Valid: all 52 cards appear exactly once.", "Válida: las 52 cartas aparecen una sola vez.")} {isDefault && L("This is Tamariz's original order.", "Es el orden original de Tamariz.")} {dirty && L("Not saved yet.", "Sin guardar.")}</Notice>
            : <Notice tone="bad">
                {draft.length !== 52 && <div>{L(`${draft.length} cards instead of 52.`, `${draft.length} cartas en lugar de 52.`)}</div>}
                {check.missing.length > 0 && <div>{L("Missing", "Faltan")}: {list(check.missing)}</div>}
                {check.duplicated.length > 0 && <div>{L("Repeated", "Repetidas")}: {list(check.duplicated)}</div>}
                {check.unknown.length > 0 && <div>{L("Not recognised", "No reconocidas")}: {check.unknown.join(", ")}</div>}
              </Notice>}
        </div>
        <div className="grid grid-cols-[repeat(auto-fill,minmax(6.6rem,1fr))] gap-2">
          {draft.slice(0, 60).map((card, i) => (
            <label key={i} className="tnum flex items-center gap-2 text-sm">
              <span className="w-5 text-right text-muted">{i + 1}</span>
              <select className="min-w-0 flex-1 rounded-lg border border-line bg-bg px-2 py-1.5 font-semibold" value={card} onChange={(e) => place(i, e.target.value)}>
                {!STANDARD_CARDS.includes(card) && <option value={card}>{card}?</option>}
                {STANDARD_CARDS.map((c) => <option key={c} value={c}>{cardLabel(c)}</option>)}
              </select>
            </label>
          ))}
        </div>
      </Panel>
      <Panel title={L("Import", "Importar")}>
        <Field label={L("Paste an exported file, or 52 card codes in order", "Pega un archivo exportado, o 52 códigos de carta en orden")} error={importError} hint="4C 2H 7D 3C …">
          <textarea rows={4} className={inputClass} value={text} onChange={(e) => setText(e.target.value)} />
        </Field>
        <Button className="mt-4" disabled={!text.trim()} onClick={() => {
          try {
            setDraft(parseStackImport(text));
            setImportError(null);
            setText("");
          } catch {
            setImportError(L("That could not be read as a stack.", "No se pudo leer como una baraja."));
          }
        }}>{L("Load into the editor", "Cargar en el editor")}</Button>
      </Panel>
    </div>
  );
}
