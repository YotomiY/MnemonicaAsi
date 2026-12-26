"use client";
import { ArrowDown, ArrowUp, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Choices, Field, Group, Notice, NumberInput, PageHeader, Panel, Select, TextInput, Toggle } from "@/components/ui";
import { useL } from "@/hooks/useLang";
import { NameAdder, RefsField, TextArea } from "./fields";
import { KIND, LEVEL, SECTION, statuses, STATUS } from "./labels";
import { blank, safeUrl, SECTIONS, type Chapter, type Item, type Step } from "./model";
import { offsetFrom, validCode } from "./pages";
import { fold } from "./text";
import { useLibrary } from "./useLibrary";

const clean = (l: string) => { const r = l.split(",").map((t) => t.trim()).filter(Boolean); return r.length ? [...new Set(r)] : undefined; };
const showContents = (c?: Chapter[]) => (c ?? []).map((x) => `${x.sheet} ${x.title}`).join("\n");
const readContents = (s: string) => s.split("\n").flatMap((l) => { const m = /^\s*(\d+)\s+(.+?)\s*$/.exec(l); return m && +m[1] > 0 ? [{ sheet: +m[1], title: m[2] }] : []; });

export function ItemEditor({ item, isNew, onDone, onCancel }: { item: Item; isNew?: boolean; onDone(saved: Item): void; onCancel(): void }) {
  const L = useL();
  const { lib, save } = useLibrary();
  const [d, setD] = useState(item);
  const [made, setMade] = useState<Item[]>([]);
  const [tags, setTags] = useState((item.tags ?? []).join(", "));
  const [aliases, setAliases] = useState((item.aliases ?? []).join(", "));
  const [contents, setContents] = useState(() => showContents(item.contents));
  const [at, setAt] = useState(() => ({ printed: 1, sheet: Math.max(1, Math.floor(1 / (item.perSheet ?? 1)) + (item.offset ?? 0)), on: item.offset !== undefined && item.offset + 1 >= 1 }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [touched, setTouched] = useState(false);
  const set = (p: Partial<Item>) => { setTouched(true); setD((x) => ({ ...x, ...p })); };
  useEffect(() => {
    if (!touched) return;
    const ask = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [touched]);

  const { kind } = d, performs = kind === "trick" || kind === "routine";
  const pool = [...lib.items, ...made], get = (id: string) => pool.find((i) => i.id === id);
  /** The id for a typed name, making a new entry if there is none. */
  const named = (k: "author" | "trick", name: string) => {
    const known = pool.find((i) => i.kind === k && fold(i.name) === fold(name));
    if (known) return known.id;
    const n = blank(k, { name });
    setMade((m) => [...m, n]);
    return n.id;
  };
  const steps = d.steps ?? [], setStep = (i: number, p: Partial<Step>) => set({ steps: steps.map((s, j) => (j === i ? { ...s, ...p } : s)) });
  const move = (i: number, by: number) => { const s = [...steps]; [s[i], s[i + by]] = [s[i + by], s[i]]; set({ steps: s }); };

  const codeError = kind === "book" && d.code && !validCode(d.code) ? L("Use 2 to 6 capital letters or digits, starting with a letter.", "Usa de 2 a 6 mayúsculas o cifras, empezando por letra.")
    : kind === "book" && d.code && lib.items.some((i) => i.id !== d.id && i.code === d.code) ? L("Another book has this code.", "Otro libro ya tiene este código.") : null;
  const urlError = d.url && !safeUrl(d.url) ? L("Start with https://", "Empieza por https://") : null;

  const submit = async () => {
    setBusy(true); setError(null);
    const used = new Set([...(d.authors ?? []), ...steps.map((s) => s.trick)]);
    const text = Object.fromEntries(Object.entries(d.text ?? {}).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trimEnd()]));
    const chapters = readContents(contents);
    const next: Item = {
      ...d, name: d.name.trim(), text, tags: clean(tags), aliases: clean(aliases), url: d.url || undefined, code: d.code || undefined,
      ...(kind === "book" && { contents: chapters.length ? chapters : undefined }),
      steps: steps.length ? steps.map((s) => ({ trick: s.trick, act: s.act?.trim() || undefined, link: s.link?.trim() || undefined })) : undefined,
    };
    try { await save(...made.filter((m) => used.has(m.id)), next); onDone(next); }
    catch (e) { setError((e as Error).message); setBusy(false); }
  };

  return (
    <form onSubmit={(e) => { e.preventDefault(); void submit(); }}>
      <PageHeader title={isNew ? L(KIND[kind].add) : L(`Edit ${item.name}`, `Editar ${item.name}`)} />
      <div className="space-y-5">
        <Panel>
          <div className="space-y-5">
            <Field label={kind === "book" ? L("Title", "Título") : L("Name", "Nombre")}><TextInput required autoFocus={isNew} value={d.name} maxLength={200} onChange={(e) => set({ name: e.target.value })} /></Field>
            {kind !== "author" && kind !== "note" && (
              <Group label={kind === "book" ? L("Authors", "Autores") : L("Creators", "Creadores")}>
                {(d.authors ?? []).length > 0 && (
                  <div className="mb-2 flex flex-wrap gap-2">
                    {d.authors!.map((a) => (
                      <span key={a} className="inline-flex items-center gap-1.5 rounded-lg bg-raised py-1.5 pl-3 pr-1.5 text-sm font-medium">{get(a)?.name ?? "?"}
                        <button type="button" className="p-1 text-muted hover:text-ink" aria-label={L(`Remove ${get(a)?.name}`, `Quitar a ${get(a)?.name}`)} onClick={() => set({ authors: d.authors!.filter((x) => x !== a) })}><X size={15} /></button>
                      </span>
                    ))}
                  </div>
                )}
                <NameAdder options={lib.items.filter((i) => i.kind === "author")} label={L("Author's name", "Nombre del autor")} button={L("Add", "Añadir")}
                  onAdd={(n) => { const id = named("author", n); if (!d.authors?.includes(id)) set({ authors: [...(d.authors ?? []), id] }); }} />
              </Group>
            )}
            {kind === "book" && (
              <div className="grid gap-4 sm:grid-cols-3">
                <Field label={L("Code for references", "Código para referencias")} error={codeError} hint={L("Write it with a page, like CC1 51, in any text.", "Escríbelo con una página, como CC1 51, en cualquier texto.")}><TextInput value={d.code ?? ""} maxLength={6} onChange={(e) => set({ code: e.target.value.toUpperCase() })} /></Field>
                <Field label={L("Year", "Año")}><TextInput value={d.year ?? ""} maxLength={20} onChange={(e) => set({ year: e.target.value || undefined })} /></Field>
                <Field label={L("Publisher", "Editorial")}><TextInput value={d.publisher ?? ""} maxLength={120} onChange={(e) => set({ publisher: e.target.value || undefined })} /></Field>
              </div>
            )}
            {performs && (
              <div className="grid gap-4 sm:grid-cols-3">
                {kind === "trick" && <Field label={L("Minutes", "Minutos")}><NumberInput value={d.minutes ?? 0} min={0} max={240} onChange={(n) => set({ minutes: n || undefined })} /></Field>}
                <Field label={L("Difficulty", "Dificultad")}><Select value={String(d.level ?? "")} onChange={(v) => set({ level: v ? (Number(v) as 1) : undefined })} options={[{ value: "", label: "–" }, ...[1, 2, 3].map((n) => ({ value: String(n), label: L(LEVEL[n]) }))]} /></Field>
                <Field label={L("Deck", "Baraja")}><TextInput value={d.deck ?? ""} maxLength={120} placeholder={L("Any, Mnemonica…", "Cualquiera, Mnemónica…")} onChange={(e) => set({ deck: e.target.value || undefined })} /></Field>
              </div>
            )}
            {kind !== "author" && <Field label={L("Tags", "Etiquetas")} hint={L("Separate them with commas. Useful for audiences: Children, Magicians.", "Sepáralas con comas. Sirven para el público: Niños, Magos.")}><TextInput value={tags} onChange={(e) => { setTouched(true); setTags(e.target.value); }} /></Field>}
            {kind === "move" && <Field label={L("Other names", "Otros nombres")} hint={L("Separate them with commas. The first time a text uses one, it links here.", "Sepáralos con comas. La primera vez que un texto use uno, enlazará aquí.")}><TextInput value={aliases} onChange={(e) => { setTouched(true); setAliases(e.target.value); }} /></Field>}
            {statuses(kind).length > 0 && <Group label={L("Status", "Estado")}><Choices value={d.status ?? ""} onChange={(s) => set({ status: s || undefined })} options={[{ value: "", label: "–" }, ...statuses(kind).map((s) => ({ value: s, label: L(STATUS[s]) }))]} /></Group>}
            {kind !== "note" && <Field label={L("Web address", "Página web")} error={urlError}><TextInput type="url" value={d.url ?? ""} placeholder="https://" onChange={(e) => set({ url: e.target.value })} /></Field>}
          </div>
        </Panel>

        {kind !== "book" && kind !== "author" && (
          <Panel title={L("Where it comes from", "De dónde viene")}><RefsField value={d.refs ?? []} onChange={(r) => set({ refs: r.length ? r : undefined })} /></Panel>
        )}

        {kind === "book" && (
          <Panel title={L("Page numbers", "Numeración")}>
            <Toggle label={L("Printed pages match the PDF through this", "Las páginas impresas se relacionan con el PDF")} hint={L("Normally found when importing. You can also set it while reading.", "Suele detectarse al importar. También se puede fijar al leer.")} checked={at.on}
              onChange={(on) => { setAt({ ...at, on }); set({ offset: on ? offsetFrom(at.sheet, at.printed, d.perSheet ?? 1) : undefined }); }} />
            {at.on && (
              <div className="mt-3 grid gap-4 sm:grid-cols-2">
                <Field label={L("Number printed in the book", "Número impreso en el libro")}><NumberInput value={at.printed} min={1} max={3000} onChange={(printed) => { setAt({ ...at, printed }); set({ offset: offsetFrom(at.sheet, printed, d.perSheet ?? 1) }); }} /></Field>
                <Field label={L("is on page … of the PDF", "está en la página … del PDF")}><NumberInput value={at.sheet} min={1} max={3000} onChange={(sheet) => { setAt({ ...at, sheet }); set({ offset: offsetFrom(sheet, at.printed, d.perSheet ?? 1) }); }} /></Field>
              </div>
            )}
            <Toggle label={L("Each PDF page shows two book pages", "Cada página del PDF muestra dos del libro")} checked={d.perSheet === 2}
              onChange={(two) => set({ perSheet: two ? 2 : undefined, ...(at.on && { offset: offsetFrom(at.sheet, at.printed, two ? 2 : 1) }) })} />
            <div className="mt-4">
              <TextArea label={L("Chapters: PDF page, then title, one per line", "Capítulos: página del PDF y título, uno por línea")} rows={4} value={contents} onChange={(v) => { setTouched(true); setContents(v); }} />
            </div>
          </Panel>
        )}

        {kind === "routine" && (
          <Panel title={L("Tricks, in order", "Juegos, en orden")}>
            <ol className="space-y-4">
              {steps.map((s, i) => (
                <li key={i} className="space-y-3 rounded-xl border border-line p-4">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{i + 1}. {get(s.trick)?.name ?? "?"}</span>
                    <span className="flex">
                      <Button size="sm" variant="ghost" disabled={!i} aria-label={L("Earlier", "Antes")} onClick={() => move(i, -1)}><ArrowUp size={17} /></Button>
                      <Button size="sm" variant="ghost" disabled={i === steps.length - 1} aria-label={L("Later", "Después")} onClick={() => move(i, 1)}><ArrowDown size={17} /></Button>
                      <Button size="sm" variant="ghost" aria-label={L("Remove", "Quitar")} onClick={() => set({ steps: steps.filter((_, j) => j !== i) })}><X size={17} /></Button>
                    </span>
                  </div>
                  <TextInput aria-label={L("Its part in the story", "Su papel en la historia")} placeholder={L("Its part in the story (optional)", "Su papel en la historia (opcional)")} value={s.act ?? ""} onChange={(e) => setStep(i, { act: e.target.value })} />
                  {i < steps.length - 1 && <TextArea rows={2} label={L("To the next trick", "Hasta el siguiente juego")} value={s.link ?? ""} onChange={(link) => setStep(i, { link })} />}
                </li>
              ))}
            </ol>
            <div className={steps.length ? "mt-4" : ""}>
              <NameAdder options={lib.items.filter((i) => i.kind === "trick")} label={L("Trick", "Juego")} button={L("Add trick", "Añadir juego")} onAdd={(n) => set({ steps: [...steps, { trick: named("trick", n) }] })} />
              <p className="mt-1.5 text-sm text-muted">{L("A name you haven't used yet becomes a new trick.", "Un nombre nuevo se convierte en un juego nuevo.")}</p>
            </div>
          </Panel>
        )}

        <Panel>
          <div className="space-y-6">
            {SECTIONS[kind].map((k) => <TextArea key={k} label={L(SECTION[k])} rows={k === "method" || k === "body" ? 9 : k === "effect" || k === "after" || k === "audience" ? 2 : 4} value={d.text?.[k] ?? ""} onChange={(v) => set({ text: { ...d.text, [k]: v } })} />)}
            <p className="text-sm text-muted">{L("Start lines with 1. for steps and - for points, and with ## for a heading. **Bold**, _italic_. [[Name]] links to any entry.", "Empieza las líneas con 1. para pasos y - para puntos, y con ## para un título. **Negrita**, _cursiva_. [[Nombre]] enlaza cualquier entrada.")}</p>
          </div>
        </Panel>
        {error && <Notice tone="bad">{L("Not saved: ", "No se guardó: ")}{error}</Notice>}
        <div className="sticky bottom-[76px] flex gap-3 bg-bg py-3 md:bottom-0">
          <Button type="submit" variant="primary" disabled={busy || !d.name.trim() || !!codeError || !!urlError}>{busy ? L("Saving…", "Guardando…") : L("Save", "Guardar")}</Button>
          <Button disabled={busy} onClick={() => { if (!touched || confirm(L("Discard your changes?", "¿Descartar los cambios?"))) onCancel(); }}>{L("Cancel", "Cancelar")}</Button>
        </div>
      </div>
    </form>
  );
}
