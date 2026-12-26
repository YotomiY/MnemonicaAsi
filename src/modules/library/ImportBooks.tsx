"use client";
import { useEffect, useRef, useState } from "react";
import { Button, Field, Panel, Select, TextInput } from "@/components/ui";
import { useL } from "@/hooks/useLang";
import { Cover } from "./Cover";
import { blank, type Item } from "./model";
import { applyFile, matchBook, splitNames, suggestCode, validCode } from "./pages";
import { inspect, type BookFile } from "./pdf";
import { fold } from "./text";
import { useLibrary } from "./useLibrary";

interface Entry { file: File; info?: BookFile; failed?: boolean; target: string; name: string; authors: string; code: string }
const NEW = "new";

/** `into`: the book was chosen beforehand. Reads each PDF, proposes which book it is, and lets the person correct that before anything is stored. */
export function ImportBooks({ files, into, onDone }: { files: File[]; into?: string; onDone(imported: number): void }) {
  const L = useL();
  const { lib, has, save, attach } = useLibrary();
  const [rows, setRows] = useState<Entry[]>(() => files.map((file) => ({ file, target: NEW, name: "", authors: "", code: "" })));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const books = lib.items.filter((i) => i.kind === "book").sort((a, b) => a.name.localeCompare(b.name));
  const started = useRef(false);
  const edit = (i: number, p: Partial<Entry>) => setRows((r) => r.map((x, j) => (j === i ? { ...x, ...p } : x)));

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      const taken = new Set<string>(), codes = books.flatMap((b) => b.code ?? []);
      for (const [i, file] of files.entries()) {
        try {
          const info = await inspect(file);
          const found = into ? lib.byId.get(into) : matchBook({ name: file.name, title: info.title, pages: info.pages }, books.filter((b) => !taken.has(b.id)), has);
          if (found) taken.add(found.id);
          const code = suggestCode(info.title, codes);
          if (!found) codes.push(code);
          edit(i, { info, target: found?.id ?? NEW, name: info.title, authors: splitNames(info.author ?? "").join("; "), code });
        } catch { edit(i, { failed: true }); }
      }
    })();
  // eslint-disable-next-line react-hooks/exhaustive-deps -- the files are read once
  }, []);

  const ready = rows.filter((r) => r.info), reading = rows.some((r) => !r.info && !r.failed);
  const used = new Set(books.flatMap((b) => b.code ?? []));
  const problem = (r: Entry, i: number): string | null => {
    if (r.target !== NEW) return rows.some((o, j) => j < i && o.info && o.target === r.target) ? L("Another file is already this book.", "Otro archivo ya es este libro.") : null;
    if (!r.name.trim()) return L("Give the book a title.", "Ponle un título al libro.");
    if (!validCode(r.code)) return L("The code needs 2 to 6 capital letters or digits and starts with a letter.", "El código lleva de 2 a 6 mayúsculas o cifras y empieza por letra.");
    if (used.has(r.code) || rows.some((o, j) => j < i && o.target === NEW && o.code === r.code)) return L("Another book has this code.", "Otro libro ya tiene este código.");
    return null;
  };

  const store = async () => {
    setBusy(true); setError(null);
    try {
      const authors = new Map(lib.items.filter((i) => i.kind === "author").map((a) => [fold(a.name), a.id]));
      for (const r of ready) {
        const fresh: Item[] = [];
        let book = lib.byId.get(r.target);
        if (!book) {
          const ids = splitNames(r.authors).map((name) => {
            const known = authors.get(fold(name));
            if (known) return known;
            const a = blank("author", { name });
            fresh.push(a); authors.set(fold(name), a.id);
            return a.id;
          });
          book = blank("book", { name: r.name.trim(), code: r.code, authors: ids });
        }
        const next = applyFile(book, r.info!);
        await save(...fresh, next);
        await attach(next, r.file);
      }
      onDone(ready.length);
    } catch (e) { setError((e as Error).message); setBusy(false); }
  };

  return (
    <Panel className="mb-7" title={L("Import books", "Importar libros")}>
      <ul className="space-y-6">
        {rows.map((r, i) => (
          <li key={i} className="flex gap-4" data-testid="import-row">
            <div className="w-20 shrink-0 sm:w-24">{r.info && <Cover book={blank("book", { name: r.name, cover: r.info.cover })} />}</div>
            <div className="min-w-0 flex-1 space-y-3">
              <p className="truncate text-sm text-muted">{r.file.name}</p>
              {!r.info ? (
                r.failed ? <p role="alert" className="text-bad">{L("This PDF could not be read. It may be damaged or need a password.", "No se pudo leer este PDF. Puede estar dañado o pedir contraseña.")}</p>
                  : <p role="status">{L("Reading the book…", "Leyendo el libro…")}</p>
              ) : (
                <>
                  {books.length > 0 && (
                    <Field label={L("This file is", "Este archivo es")}>
                      <Select value={r.target} onChange={(target) => edit(i, { target })}
                        options={[{ value: NEW, label: L("A new book", "Un libro nuevo") }, ...books.map((b) => ({ value: b.id, label: `${b.name}${has(b.id) ? L(" (replaces its PDF)", " (sustituye su PDF)") : ""}` }))]} />
                    </Field>
                  )}
                  {r.target === NEW && (
                    <div className="grid gap-3 sm:grid-cols-[2fr_2fr_1fr]">
                      <Field label={L("Title", "Título")}><TextInput value={r.name} onChange={(e) => edit(i, { name: e.target.value })} /></Field>
                      <Field label={L("Author", "Autor")}><TextInput value={r.authors} placeholder={L("Name; other name", "Nombre; otro nombre")} onChange={(e) => edit(i, { authors: e.target.value })} /></Field>
                      <Field label={L("Code", "Código")}><TextInput value={r.code} maxLength={6} onChange={(e) => edit(i, { code: e.target.value.toUpperCase() })} /></Field>
                    </div>
                  )}
                  <Numbers entry={r} book={lib.byId.get(r.target)} />
                  {problem(r, i) && <p role="alert" className="text-sm text-bad">{problem(r, i)}</p>}
                </>
              )}
            </div>
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="mt-5 text-bad">{L("Not everything was saved: ", "No se guardó todo: ")}{error}</p>}
      <div className="mt-6 flex gap-3">
        <Button variant="primary" disabled={busy || reading || !ready.length || rows.some((r, i) => r.info && problem(r, i))} onClick={() => void store()}>
          {busy ? L("Saving…", "Guardando…") : L("Add to my library", "Añadir a mi biblioteca")}
        </Button>
        <Button disabled={busy} onClick={() => onDone(0)}>{L("Cancel", "Cancelar")}</Button>
      </div>
    </Panel>
  );
}

function Numbers({ entry, book }: { entry: Entry; book?: Item }) {
  const L = useL();
  const next = applyFile(book ?? blank("book"), entry.info!);
  return (
    <p className="text-sm text-muted">
      {entry.info!.pages} {L("PDF pages", "páginas en el PDF")}{entry.info!.contents.length > 0 && `, ${entry.info!.contents.length} ${L("chapters", "capítulos")}`}.{" "}
      {next.offset !== undefined
        ? L("Page numbers recognised, so references will open the right page.", "Numeración reconocida: las referencias abrirán la página correcta.")
        : L("No page numbers found. Set them once while reading: open any page and type its printed number.", "No se encontró la numeración. Indícala una vez al leer: abre una página y escribe su número impreso.")}
    </p>
  );
}
