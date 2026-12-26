"use client";
import { ChevronLeft, ChevronRight, FileUp, ZoomIn, ZoomOut } from "lucide-react";
import Link from "next/link";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { useEffect, useRef, useState } from "react";
import { Button, Field, Notice, Panel, Select, TextInput } from "@/components/ui";
import { useL } from "@/hooks/useLang";
import { BookNotes } from "./BookNotes";
import { NameAdder } from "./fields";
import { ImportBooks } from "./ImportBooks";
import { itemUrl, KIND, refText } from "./labels";
import { blank, type Item, type Kind } from "./model";
import { Back } from "./ItemPage";
import { offsetFrom, printedOn, sheetFor } from "./pages";
import { openPdf } from "./pdf";
import { fold } from "./text";
import { useLibrary } from "./useLibrary";

interface Target { page?: number; label?: string; sheet?: number }

export function ReaderPage({ id, target }: { id: string; target: Target }) {
  const L = useL();
  const { lib, has, file } = useLibrary();
  const book = lib.byId.get(id);
  const [pdf, setPdf] = useState<PDFDocumentProxy | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<File[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const available = !!book && has(id), current = useRef({ book, file });
  useEffect(() => { current.current = { book, file }; });
  useEffect(() => {
    if (!available) return;
    let live = true, doc: PDFDocumentProxy | null = null;
    (async () => {
      const blob = await current.current.file(current.current.book!);
      if (!blob) throw new Error("missing");
      doc = await openPdf(blob);
      if (live) { setPdf(doc); setError(null); } else void doc.loadingTask.destroy();
    })().catch((e: Error) => live && setError(e.message));
    return () => { live = false; setPdf(null); if (doc) void doc.loadingTask.destroy(); };
  }, [available, id]);

  if (!book) return <><Back /><Notice>{L("This book no longer exists.", "Este libro ya no existe.")}</Notice></>;
  const where = refText(L, { book: id, ...target }, book);
  return (
    <>
      <Back href={itemUrl(id)}>{book.name}</Back>
      {picked.length > 0 && <ImportBooks key={picked[0].name + picked[0].size} files={picked} into={id} onDone={() => setPicked([])} />}
      <input ref={input} type="file" accept="application/pdf,.pdf" hidden data-testid="reader-pdf" onChange={(e) => { setPicked([...(e.target.files ?? [])]); e.target.value = ""; }} />
      {!available ? !picked.length && (
        <Panel title={where}>
          <p className="mb-4 max-w-prose">{L("Add the PDF of this book once, and this link will open it at the right place.", "Añade una vez el PDF de este libro y este enlace lo abrirá en el sitio exacto.")}</p>
          <Button variant="primary" onClick={() => input.current?.click()}><FileUp size={18} aria-hidden /> {L("Choose the PDF", "Elegir el PDF")}</Button>
        </Panel>
      ) : error ? (
        <Notice tone="bad"><p className="mb-3">{L("The book could not be opened. ", "No se pudo abrir el libro. ")}{error}</p><Button size="sm" onClick={() => input.current?.click()}>{L("Choose the PDF again", "Elegir de nuevo el PDF")}</Button></Notice>
      ) : !pdf ? <p role="status" className="text-muted">{L("Opening the book…", "Abriendo el libro…")}</p>
        : <Reader book={book} pdf={pdf} target={target} />}
    </>
  );
}

function Reader({ book, pdf, target }: { book: Item; pdf: PDFDocumentProxy; target: Target }) {
  const L = useL();
  const { lib, save } = useLibrary();
  const last = pdf.numPages, clamp = (n: number) => Math.min(last, Math.max(1, n));
  const [sheet, setSheet] = useState(() => clamp(target.sheet ?? sheetFor(book, target) ?? 1));
  const [zoom, setZoom] = useState(1);
  const [width, setWidth] = useState(0);
  const [failed, setFailed] = useState<string | null>(null);
  const [draft, setDraft] = useState<string | null>(null);
  const [fix, setFix] = useState("");
  const canvas = useRef<HTMLCanvasElement>(null), frame = useRef<HTMLDivElement>(null);
  const printed = printedOn(book, sheet), known = book.offset !== undefined;
  // The link asked for a page, but nobody has said yet where the numbers are.
  const lost = target.sheet === undefined && (target.page !== undefined || !!target.label) && sheetFor(book, target) === null;
  const turn = (by: number) => { setSheet((s) => clamp(s + by)); setDraft(null); };

  useEffect(() => {
    const o = new ResizeObserver(([e]) => setWidth(Math.floor(e.contentRect.width)));
    o.observe(frame.current!);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    if (!width) return;
    let task: RenderTask | null = null, live = true;
    void (async () => {
      const page = await pdf.getPage(sheet);
      if (!live) return;
      const one = page.getViewport({ scale: 1 });
      // Fits the width; on wide screens it stays a comfortable reading size.
      const css = (Math.min(width, book.perSheet === 2 ? 1400 : 860) / one.width) * zoom;
      const sharp = Math.min(devicePixelRatio || 1, 2.5, Math.sqrt(14e6 / (one.width * one.height * css * css)));
      // Drawn aside and swapped in, so turning a page doesn't flash.
      const viewport = page.getViewport({ scale: css * sharp }), next = document.createElement("canvas");
      next.width = Math.floor(viewport.width); next.height = Math.floor(viewport.height);
      task = page.render({ canvas: next, viewport });
      await task.promise;
      const c = canvas.current;
      if (!live || !c) return;
      c.width = next.width; c.height = next.height;
      c.style.width = `${one.width * css}px`;
      c.getContext("2d")!.drawImage(next, 0, 0);
      c.dataset.sheet = String(sheet);
      setFailed(null);
    })().catch((e: Error) => { if (live && e.name !== "RenderingCancelledException") setFailed(e.message); });
    return () => { live = false; task?.cancel(); };
  }, [pdf, sheet, width, zoom, book.perSheet]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea, select")) return;
      if (e.key === "ArrowRight" || e.key === "ArrowLeft") { setSheet((s) => Math.min(last, Math.max(1, s + (e.key === "ArrowRight" ? 1 : -1)))); setDraft(null); }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, [last]);

  const jump = () => {
    const n = Number(draft);
    if (draft && n > 0) setSheet(clamp((known ? sheetFor(book, { page: n }) : n) ?? 1));
    setDraft(null);
  };
  const align = (perSheet: 1 | 2) => {
    const n = Number(fix);
    if (n > 0) void save({ ...book, offset: offsetFrom(sheet, n, perSheet), perSheet: perSheet === 2 ? 2 : undefined }).then(() => setFix(""), (e: Error) => setFailed(e.message));
  };
  const here = (lib.mentions.get(book.id) ?? []).filter((m) => m.ref.page !== undefined && printed.some((p) => p === m.ref.page || (m.ref.to !== undefined && p > m.ref.page! && p <= m.ref.to)));

  return (
    <div className="gap-7 xl:grid xl:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="min-w-0">
        <div className="sticky top-[57px] z-20 -mx-4 mb-3 flex items-center gap-1 bg-bg px-4 py-2 sm:-mx-8 sm:px-8 md:top-0">
          <Button size="sm" aria-label={L("Previous page", "Página anterior")} disabled={sheet <= 1} onClick={() => turn(-1)}><ChevronLeft size={20} /></Button>
          <form className="flex items-center gap-2 px-1" onSubmit={(e) => { e.preventDefault(); jump(); (document.activeElement as HTMLElement).blur(); }}>
            <label className="text-sm text-muted" htmlFor="reader-page">{known ? L("Page", "Página") : L("PDF page", "Página del PDF")}</label>
            <TextInput id="reader-page" className="tnum !w-20 !px-2 !py-1.5 text-center" inputMode="numeric" value={draft ?? (known ? (printed.join("–") || "–") : sheet)}
              onFocus={(e) => e.target.select()} onChange={(e) => setDraft(e.target.value.replace(/\D/g, ""))} onBlur={jump} />
            <span className="tnum hidden text-sm text-muted sm:inline">{L(`${sheet} of ${last} in the PDF`, `${sheet} de ${last} en el PDF`)}</span>
          </form>
          <Button size="sm" aria-label={L("Next page", "Página siguiente")} disabled={sheet >= last} onClick={() => turn(1)}><ChevronRight size={20} /></Button>
          <span className="flex-1" />
          <Button size="sm" variant="ghost" aria-label={L("Smaller", "Reducir")} disabled={zoom <= 1} onClick={() => setZoom((z) => z - 0.5)}><ZoomOut size={19} /></Button>
          <Button size="sm" variant="ghost" aria-label={L("Larger", "Ampliar")} disabled={zoom >= 3} onClick={() => setZoom((z) => z + 0.5)}><ZoomIn size={19} /></Button>
        </div>
        {lost && <div className="mb-3"><Notice tone="warn">{L(`This link goes to ${refText(L, { book: book.id, ...target }, book)}, but the app doesn't know yet where that is in this PDF. `, `Este enlace va a ${refText(L, { book: book.id, ...target }, book)}, pero la app aún no sabe dónde está en este PDF. `)}
          {target.label ? L("Add the chapter in Edit.", "Añade el capítulo en Editar.") : L("Go to any page with a printed number and type it under “Page numbers”.", "Ve a una página con número impreso y escríbelo en «Numeración».")}</Notice></div>}
        {failed && <div className="mb-3"><Notice tone="bad">{failed}</Notice></div>}
        <div ref={frame} className="overflow-x-auto"><canvas ref={canvas} aria-label={L("Book page", "Página del libro")} role="img" className="mx-auto block max-w-none rounded-md bg-white" /></div>
      </div>
      <aside className="mt-7 space-y-5 xl:mt-2">
        {known && printed.length > 0 && <BookNotes key={printed[0]} book={book} pages={printed} />}
        {printed.length > 0 && (
          <Panel title={L("Linked to this page", "Enlazado a esta página")}>
            {here.length > 0 && <ul className="mb-4 space-y-1.5">{here.map((m, i) => <li key={i}><Link className="font-medium underline decoration-muted underline-offset-4" href={itemUrl(m.item.id)}>{m.item.name}</Link> <span className="text-sm text-muted">{L(KIND[m.item.kind].one).toLowerCase()}</span></li>)}</ul>}
            <LinkHere key={printed[0]} book={book} page={printed[0]} />
          </Panel>
        )}
        <Panel title={L("Page numbers", "Numeración")}>
          <p className="mb-3 text-sm text-muted">{known ? L("If the number above doesn't match the one printed on this page, type the printed one.", "Si el número de arriba no coincide con el impreso en esta página, escribe el impreso.") : L("Type the number printed on this page, and every reference to this book will open the right one.", "Escribe el número impreso en esta página y todas las referencias a este libro abrirán la correcta.")}</p>
          <Field label={L("Number printed here", "Número impreso aquí")}><TextInput inputMode="numeric" value={fix} onChange={(e) => setFix(e.target.value.replace(/\D/g, ""))} /></Field>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" disabled={!Number(fix)} onClick={() => align(1)}>{L("Use it", "Usar")}</Button>
            <Button size="sm" disabled={!Number(fix)} onClick={() => align(2)}>{L("Two book pages per sheet", "Dos páginas del libro por hoja")}</Button>
          </div>
        </Panel>
        {(book.contents ?? []).length > 0 && (
          <Panel title={L("Contents", "Índice")}>
            <ul className="max-h-96 space-y-1 overflow-y-auto">{book.contents!.map((c, i) => <li key={i}><button type="button" className="text-left hover:underline" onClick={() => { setSheet(clamp(c.sheet)); scrollTo(0, 0); }}>{c.title}</button></li>)}</ul>
          </Panel>
        )}
      </aside>
    </div>
  );
}

/** Adds this page to the sources of a trick, routine, move or note. */
function LinkHere({ book, page }: { book: Item; page: number }) {
  const L = useL();
  const { lib, save } = useLibrary();
  const [kind, setKind] = useState<Kind>("trick");
  const [error, setError] = useState<string | null>(null);
  const options = lib.items.filter((i) => i.kind === kind);
  const add = (name: string) => {
    const known = options.find((i) => fold(i.name) === fold(name)), item = known ?? blank(kind, { name });
    if (item.refs?.some((r) => r.book === book.id && r.page === page)) return;
    save({ ...item, refs: [...(item.refs ?? []), { book: book.id, page }] }).then(() => setError(null), (e: Error) => setError(e.message));
  };
  return (
    <div className="space-y-2">
      <Select aria-label={L("What to link", "Qué enlazar")} value={kind} onChange={(k) => setKind(k)} options={(["trick", "routine", "move", "note"] as Kind[]).map((k) => ({ value: k, label: L(KIND[k].one) }))} />
      <NameAdder key={kind} options={options} label={L("Name, new or known", "Nombre, nuevo o conocido")} button={L("Link", "Enlazar")} onAdd={add} />
      {error && <p role="alert" className="text-sm text-bad">{error}</p>}
      <Link className="inline-block text-sm font-medium text-muted underline underline-offset-4 hover:text-ink" href={`/library/new?kind=${kind}&book=${encodeURIComponent(book.id)}&page=${page}`}>{L("Write a full entry from this page", "Escribir una entrada completa desde esta página")}</Link>
    </div>
  );
}
