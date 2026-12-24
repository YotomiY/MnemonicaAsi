"use client";
import { ArrowDown, ArrowUp, Trash2 } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Button, Choices, Field, Group, inputClass, Notice, NumberInput, Panel, Select, TextInput } from "@/components/ui";
import type { AcaanConfig } from "@/data/acaan";
import { cardLabel } from "@/data/cards";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { checkCoverage, createEngine, parseAcaanImport } from "@/modules/acaan/rules";
import { useDifficultyLabels } from "@/modules/settings/SharedFields";
import { download } from "@/utils/export";
import { useSave } from "./useSave";

/** Shows the rule format. Plain arithmetic with no connection to the routine. */
const SAMPLE = {
  breakRules: [
    { when: "num == 52", accept: ["0"], note: "Sample: a special case" },
    { when: "", accept: ["mod(pos + num, 52)"], note: "Sample: every other case" },
  ],
  handlingOptions: [{ id: "a", label: "Sample option A" }, { id: "b", label: "Sample option B" }],
  handlingRules: [{ when: "brk > 26", accept: ["a"] }, { when: "", accept: ["b"] }],
};

export function AcaanAdmin() {
  const { config, store } = useApp();
  const [draft, setDraft] = useState<AcaanConfig | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    store.loadAcaanDraft().then((d) => live && setDraft({ ...config.acaan, ...d }), (e: Error) => live && setError(e.message));
    return () => { live = false; };
    // Only on opening: publishing must not reload the editor.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [store]);
  if (error) return <Notice tone="bad">{error}</Notice>;
  return draft && <Editor draft={draft} setDraft={setDraft} />;
}

function RowTools({ i, n, move, remove }: { i: number; n: number; move(to: number): void; remove(): void }) {
  const L = useL();
  return (
    <div className="flex">
      <Button variant="ghost" size="sm" aria-label={L("Move up", "Subir")} disabled={i === 0} onClick={() => move(i - 1)}><ArrowUp size={16} /></Button>
      <Button variant="ghost" size="sm" aria-label={L("Move down", "Bajar")} disabled={i === n - 1} onClick={() => move(i + 1)}><ArrowDown size={16} /></Button>
      <Button variant="ghost" size="sm" aria-label={L("Remove", "Quitar")} onClick={remove}><Trash2 size={16} /></Button>
    </div>
  );
}

function Editor({ draft: d, setDraft }: { draft: AcaanConfig; setDraft(c: AcaanConfig): void }) {
  const L = useL();
  const { config, saveConfig, store } = useApp();
  const { busy, result, run } = useSave();
  const levels = useDifficultyLabels();
  const [card, setCard] = useState(config.mnemonica[0]);
  const [num, setNum] = useState(10);
  const [text, setText] = useState("");
  const [importError, setImportError] = useState<string | null>(null);

  const set = (p: Partial<AcaanConfig>) => setDraft({ ...d, ...p });
  const edit = <T,>(list: T[], i: number, p: Partial<T>) => list.map((x, j) => (j === i ? { ...x, ...p } : x));
  const move = <T,>(list: T[], from: number, to: number) => {
    const next = [...list];
    next.splice(to, 0, ...next.splice(from, 1));
    return next;
  };
  const without = <T,>(list: T[], i: number) => list.filter((_, j) => j !== i);

  const report = useMemo(() => checkCoverage(d, config.mnemonica), [d, config.mnemonica]);
  const test = useMemo(() => createEngine(d).solve(config.mnemonica, card, num), [d, config.mnemonica, card, num]);
  const hasRules = d.breakRules.length > 0 || d.handlingRules.length > 0;
  const live = createEngine(config.acaan);
  const canPublish = report.valid && (!hasRules || d.source.trim() !== "");
  const addOption = () => {
    let n = d.handlingOptions.length + 1;
    while (d.handlingOptions.some((o) => o.id === `option${n}`)) n++;
    set({ handlingOptions: [...d.handlingOptions, { id: `option${n}`, label: "" }] });
  };

  return (
    <div className="space-y-5">
      <Notice tone={live.breakReady && live.handlingReady ? "good" : "warn"}>
        {live.breakReady && live.handlingReady
          ? L("Published: all three stages are available for training.", "Publicado: las tres fases están disponibles para entrenar.")
          : L("The app ships without the break and handling rules because the routine's instructions were not supplied. Enter them here from your own source; nothing is guessed.", "La app se entrega sin las reglas de la break y del manejo porque no se facilitaron las instrucciones del juego. Introdúcelas aquí desde tu propia fuente; no se inventa nada.")}
      </Notice>

      <Panel title={L("How rules work", "Cómo funcionan las reglas")} action={<Button size="sm" onClick={() => (!hasRules || confirm(L("Replace the rules in the editor?", "¿Sustituir las reglas del editor?"))) && set({ ...SAMPLE, source: "" })}>{L("Insert a sample (not the routine)", "Insertar un ejemplo (no es el juego)")}</Button>}>
        <p className="mb-3 max-w-prose text-muted">{L("Rules are read from top to bottom and the first whose condition is true gives the answer. Leave the condition empty for “in all other cases”.", "Las reglas se leen de arriba abajo y la primera cuya condición se cumple da la respuesta. Deja la condición vacía para «en los demás casos».")}</p>
        <dl className="grid gap-x-8 gap-y-1 text-sm sm:grid-cols-2">
          {[
            ["pos", L("position of the card, 1–52", "posición de la carta, 1–52")],
            ["num", L("the random number, 1–52", "el número aleatorio, 1–52")],
            ["brk", L("break found in stage 2 (handling only)", "break de la fase 2 (solo manejo)")],
            ["value, suit, red", L("1–13 · spades 1, hearts 2, diamonds 3, clubs 4 · 1 if red", "1–13 · picas 1, corazones 2, diamantes 3, tréboles 4 · 1 si es roja")],
            ["+ - * / ( )  mod(a, 52)  abs min max", L("arithmetic; mod wraps around the deck", "aritmética; mod da la vuelta a la baraja")],
            ["== != < > <= >=  and or not", L("conditions", "condiciones")],
          ].map(([k, v]) => <div key={k}><dt className="inline font-semibold">{k}</dt> <dd className="inline text-muted">{v}</dd></div>)}
        </dl>
      </Panel>

      <Panel title={L("Stage 2: break", "Fase 2: break")}>
        <Field label={L("Question shown", "Pregunta que se muestra")} hint={L("Empty uses “Where must the break be obtained?”", "Vacío usa «¿Dónde hay que obtener la break?»")}>
          <TextInput value={d.breakQuestion} maxLength={200} onChange={(e) => set({ breakQuestion: e.target.value })} />
        </Field>
        <ol className="my-5 space-y-3">
          {d.breakRules.map((r, i) => (
            <li key={i} className="grid gap-3 rounded-xl border border-line p-4 md:grid-cols-[1fr_1fr_1fr_auto] md:items-end">
              <Field label={L(`${i + 1}. When`, `${i + 1}. Cuando`)}><TextInput value={r.when} placeholder={L("always", "siempre")} spellCheck={false} onChange={(e) => set({ breakRules: edit(d.breakRules, i, { when: e.target.value }) })} /></Field>
              <Field label={L("Break is (separate alternatives with ;)", "La break es (separa alternativas con ;)")}><TextInput value={r.accept.join(";")} spellCheck={false} onChange={(e) => set({ breakRules: edit(d.breakRules, i, { accept: e.target.value.split(";") }) })} /></Field>
              <Field label={L("Note", "Nota")}><TextInput value={r.note ?? ""} onChange={(e) => set({ breakRules: edit(d.breakRules, i, { note: e.target.value }) })} /></Field>
              <RowTools i={i} n={d.breakRules.length} move={(to) => set({ breakRules: move(d.breakRules, i, to) })} remove={() => set({ breakRules: without(d.breakRules, i) })} />
            </li>
          ))}
        </ol>
        <Button onClick={() => set({ breakRules: [...d.breakRules, { when: "", accept: [""], note: "" }] })}>{L("Add break rule", "Añadir regla de break")}</Button>
        <p className="mt-3 text-sm text-muted">{L("Answers must be whole numbers from 0 to 52. Use 0 if no break is needed.", "Las respuestas deben ser números enteros de 0 a 52. Usa 0 si no hace falta break.")}</p>
      </Panel>

      <Panel title={L("Stage 3: handling", "Fase 3: manejo")}>
        <Field label={L("Question shown", "Pregunta que se muestra")} hint={L("Empty uses “How must the deck be taken?”", "Vacío usa «¿De qué manera hay que coger el mazo?»")}>
          <TextInput value={d.handlingQuestion} maxLength={200} onChange={(e) => set({ handlingQuestion: e.target.value })} />
        </Field>
        <h3 className="mb-2 mt-5 font-semibold">{L("Answer options", "Opciones de respuesta")}</h3>
        <ul className="space-y-2">
          {d.handlingOptions.map((o, i) => (
            <li key={o.id} className="flex items-center gap-2">
              <TextInput aria-label={L(`Option ${i + 1}`, `Opción ${i + 1}`)} value={o.label} maxLength={120} placeholder={L("Describe this way of handling the deck", "Describe esta manera de coger el mazo")} onChange={(e) => set({ handlingOptions: edit(d.handlingOptions, i, { label: e.target.value }) })} />
              <RowTools i={i} n={d.handlingOptions.length} move={(to) => set({ handlingOptions: move(d.handlingOptions, i, to) })}
                remove={() => set({ handlingOptions: without(d.handlingOptions, i), handlingRules: d.handlingRules.map((r) => ({ ...r, accept: r.accept.filter((a) => a !== o.id) })) })} />
            </li>
          ))}
        </ul>
        <Button className="mt-3" disabled={d.handlingOptions.length >= 9} onClick={addOption}>{L("Add option", "Añadir opción")}</Button>
        <h3 className="mb-2 mt-6 font-semibold">{L("Rules", "Reglas")}</h3>
        <ol className="mb-3 space-y-3">
          {d.handlingRules.map((r, i) => (
            <li key={i} className="grid gap-3 rounded-xl border border-line p-4 md:grid-cols-[1fr_2fr_auto] md:items-end">
              <Field label={L(`${i + 1}. When`, `${i + 1}. Cuando`)}><TextInput value={r.when} placeholder={L("always", "siempre")} spellCheck={false} onChange={(e) => set({ handlingRules: edit(d.handlingRules, i, { when: e.target.value }) })} /></Field>
              <Group label={L("Accepted answers", "Respuestas aceptadas")}>
                <Choices value={r.accept} options={d.handlingOptions.map((o, n) => ({ value: o.id, label: o.label || L(`Option ${n + 1}`, `Opción ${n + 1}`) }))}
                  onChange={(id) => set({ handlingRules: edit(d.handlingRules, i, { accept: r.accept.includes(id) ? r.accept.filter((x) => x !== id) : [...r.accept, id] }) })} />
              </Group>
              <RowTools i={i} n={d.handlingRules.length} move={(to) => set({ handlingRules: move(d.handlingRules, i, to) })} remove={() => set({ handlingRules: without(d.handlingRules, i) })} />
            </li>
          ))}
        </ol>
        <Button disabled={d.handlingOptions.length < 2} onClick={() => set({ handlingRules: [...d.handlingRules, { when: "", accept: [] }] })}>{L("Add handling rule", "Añadir regla de manejo")}</Button>
      </Panel>

      <Panel title={L("Challenge mode time limit", "Límite de tiempo del modo Desafío")}>
        <div className="grid gap-4 sm:grid-cols-3">
          {(["easy", "normal", "hard"] as const).map((k) => (
            <Field key={k} label={`${levels[k]} (${L("seconds", "segundos")})`}><NumberInput value={d.challengeSeconds[k]} min={1} max={600} onChange={(n) => set({ challengeSeconds: { ...d.challengeSeconds, [k]: n } })} /></Field>
          ))}
        </div>
      </Panel>

      <Panel title={L("Test before publishing", "Probar antes de publicar")}>
        <div className="grid gap-4 sm:grid-cols-[1fr_1fr_2fr] sm:items-end">
          <Field label={L("Card", "Carta")}><Select value={card} onChange={setCard} options={config.mnemonica.map((c, i) => ({ value: c, label: `${cardLabel(c)} (${i + 1})` }))} /></Field>
          <Field label={L("Number", "Número")}><NumberInput value={num} min={1} max={52} onChange={setNum} /></Field>
          <div className="tnum pb-2.5" role="status">
            {L("Break", "Break")}: <b>{test.breaks?.join(" / ") ?? "–"}</b><br />
            {L("Handling", "Manejo")}: <b>{test.handling?.map((id) => d.handlingOptions.find((o) => o.id === id)?.label || id).join(" / ") ?? "–"}</b>
          </div>
        </div>
        <div className="mt-5">
          {!hasRules ? <Notice>{L("No rules yet.", "Aún no hay reglas.")}</Notice>
            : report.valid ? <Notice tone="good">{L(`All ${report.checked.toLocaleString()} card and number combinations have an answer. Compare a few with your source above.`, `Las ${report.checked.toLocaleString()} combinaciones de carta y número tienen respuesta. Compara algunas con tu fuente arriba.`)}</Notice>
            : <Notice tone="bad">
                {report.errors.map((e) => <div key={e}>{e}</div>)}
                {report.problemCount > 0 && <div className="mb-1 font-semibold">{L(`${report.problemCount} combinations have a problem, for example:`, `${report.problemCount} combinaciones tienen un problema, por ejemplo:`)}</div>}
                {report.problems.map((p, i) => <div key={i} className="tnum">{cardLabel(p.card)} ({p.pos}), {p.num}: {p.reason}</div>)}
              </Notice>}
        </div>
      </Panel>

      <Panel title={L("Publish", "Publicar")}>
        <Field label={L("Source of these rules", "Fuente de estas reglas")} hint={L("Required, so it is clear they come from the routine: book and page, video and minute…", "Obligatoria, para que conste que vienen del juego: libro y página, vídeo y minuto…")}>
          <TextInput value={d.source} maxLength={300} onChange={(e) => set({ source: e.target.value })} />
        </Field>
        <div className="mt-5 flex flex-wrap gap-3">
          <Button variant="primary" disabled={busy || !canPublish} onClick={() => run(async () => { await store.saveAcaanDraft(d); await saveConfig("acaan", d); }, L("Published.", "Publicado."))}>{L("Publish", "Publicar")}</Button>
          <Button disabled={busy} onClick={() => run(() => store.saveAcaanDraft(d), L("Draft saved. Users still see the published version.", "Borrador guardado. Los usuarios siguen viendo la versión publicada."))}>{L("Save draft", "Guardar borrador")}</Button>
          <Button onClick={() => confirm(L("Discard the draft and load the published rules?", "¿Descartar el borrador y cargar las reglas publicadas?")) && setDraft(config.acaan)}>{L("Load published version", "Cargar la versión publicada")}</Button>
          <Button onClick={() => download("acaan-rules.json", JSON.stringify(d, null, 2), "application/json")}>{L("Export", "Exportar")}</Button>
        </div>
        {result && <div className="mt-4"><Notice tone={result.ok ? "good" : "bad"}>{result.text}</Notice></div>}
        <details className="mt-5">
          <summary className="font-medium">{L("Import rules", "Importar reglas")}</summary>
          <div className="mt-3 space-y-3">
            <Field label={L("Paste an exported file", "Pega un archivo exportado")} error={importError}><textarea rows={5} className={inputClass} value={text} onChange={(e) => setText(e.target.value)} /></Field>
            <Button disabled={!text.trim()} onClick={() => {
              try {
                setDraft(parseAcaanImport(text, d));
                setImportError(null);
                setText("");
              } catch (e) {
                setImportError(e instanceof Error ? e.message : String(e));
              }
            }}>{L("Load into the editor", "Cargar en el editor")}</Button>
          </div>
        </details>
      </Panel>
    </div>
  );
}
