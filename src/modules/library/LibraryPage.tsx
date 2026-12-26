"use client";
import { Download, FileUp, Plus, Upload } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { Button, Choices, cx, inputClass, Notice, PageHeader, Select } from "@/components/ui";
import { useL } from "@/hooks/useLang";
import { download } from "@/utils/export";
import { Cover } from "./Cover";
import { ImportBooks } from "./ImportBooks";
import { itemUrl, KIND, LEVEL, statuses, STATUS } from "./labels";
import { exportLibrary, KINDS, mergeItems, parseLibrary, SUMMARY, type Item, type Kind } from "./model";
import { plainText } from "./RichText";
import { search } from "./text";
import { useLibrary } from "./useLibrary";

const VIEW = "cmts:library-view";
interface View { kind: Kind; tag: string; level: string; status: string }

export function LibraryPage() {
  const L = useL();
  const { lib, put, hasAccount } = useLibrary();
  const [view, setView] = useState<View>(() => {
    const start: View = { kind: "book", tag: "", level: "", status: "" };
    try { return { ...start, ...JSON.parse(sessionStorage.getItem(VIEW) ?? "{}") }; } catch { return start; }
  });
  const change = (p: Partial<View>) => { const v = { ...view, ...p }; setView(v); sessionStorage.setItem(VIEW, JSON.stringify(v)); };
  const [query, setQuery] = useState("");
  const [pdfs, setPdfs] = useState<File[]>([]);
  const [message, setMessage] = useState<{ tone: "good" | "bad"; text: string } | null>(null);
  const [drag, setDrag] = useState(false);
  const pdfInput = useRef<HTMLInputElement>(null), jsonInput = useRef<HTMLInputElement>(null);

  const { kind } = view, searching = query.trim() !== "";
  const all = search(lib, query, searching ? undefined : kind);
  const tags = [...new Set(lib.items.filter((i) => i.kind === kind).flatMap((i) => i.tags ?? []))].sort();
  // A filter that no longer exists here is ignored.
  const tag = tags.includes(view.tag) ? view.tag : "", status = statuses(kind).includes(view.status) ? view.status : "";
  const level = kind === "routine" || kind === "trick" ? view.level : "";
  const shown = searching ? all : all.filter((i) => (!tag || i.tags?.includes(tag)) && (!level || (i.level ?? 9) <= Number(level)) && (!status || i.status === status));

  const doubled = lib.items.filter((i) => i.code && lib.items.some((o) => o !== i && o.code === i.code)).sort((a, b) => a.code!.localeCompare(b.code!));

  const take = async (files: File[]) => {
    setMessage(null);
    const books = files.filter((f) => f.type === "application/pdf" || /\.pdf$/i.test(f.name));
    if (books.length) setPdfs(books);
    const library = files.find((f) => /\.json$/i.test(f.name));
    if (library)
      try {
        const incoming = parseLibrary(await library.text()), news = mergeItems(incoming, lib.items);
        try {
          await put(news);
          setMessage({ tone: "good", text: L(`${news.length} entries added or updated, ${incoming.length - news.length} already up to date.`, `${news.length} entradas añadidas o actualizadas, ${incoming.length - news.length} ya estaban al día.`) });
        } catch (e) { setMessage({ tone: "bad", text: L("The library could not be saved: ", "No se pudo guardar la biblioteca: ") + (e as Error).message }); }
      } catch { setMessage({ tone: "bad", text: L("This file is not a library exported from this app.", "Este archivo no es una biblioteca exportada de esta app.") }); }
    if (!books.length && !library) setMessage({ tone: "bad", text: L("Choose PDF books or a library file (.json).", "Elige libros en PDF o un archivo de biblioteca (.json).") });
  };

  return (
    <div onDragOver={(e) => { if (e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setDrag(false); }}
      onDrop={(e) => { e.preventDefault(); setDrag(false); void take([...e.dataTransfer.files]); }}
      className={cx("rounded-2xl", drag && "outline-2 outline-offset-8 outline-dashed outline-accent")}>
      <PageHeader title={L("Library", "Biblioteca")} action={
        <div className="flex flex-wrap gap-2">
          <Button onClick={() => pdfInput.current?.click()} variant={lib.items.length ? "secondary" : "primary"}><FileUp size={18} aria-hidden /> {L("Import PDF books", "Importar libros PDF")}</Button>
          <Link href={`/library/new?kind=${kind}`} className="inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 font-semibold text-accent-ink hover:opacity-90"><Plus size={18} aria-hidden /> {L(...KIND[kind].add)}</Link>
        </div>
      } />
      <input ref={pdfInput} type="file" accept="application/pdf,.pdf" multiple hidden data-testid="pdf-input" onChange={(e) => { void take([...(e.target.files ?? [])]); e.target.value = ""; }} />
      <input ref={jsonInput} type="file" accept="application/json,.json" hidden data-testid="json-input" onChange={(e) => { void take([...(e.target.files ?? [])]); e.target.value = ""; }} />
      {message && <div className="mb-5"><Notice tone={message.tone}>{message.text}</Notice></div>}
      {pdfs.length > 0 && <ImportBooks files={pdfs} onDone={(n) => { setPdfs([]); if (n) { change({ kind: "book" }); setMessage({ tone: "good", text: L(`${n} ${n === 1 ? "book" : "books"} imported.`, `${n} ${n === 1 ? "libro importado" : "libros importados"}.`) }); } }} />}

      {doubled.length > 0 && <div className="mb-5"><Notice tone="warn">{L("These books share a code, so references to it are ambiguous. Change one of them in Edit: ", "Estos libros comparten código, así que las referencias son ambiguas. Cambia uno en Editar: ")}{doubled.map((b, i) => <span key={b.id}>{i > 0 && ", "}<Link className="underline underline-offset-4" href={itemUrl(b.id)}>{b.name} ({b.code})</Link></span>)}</Notice></div>}

      <div className="mb-5 space-y-4">
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} className={inputClass}
          aria-label={L("Search the whole library", "Buscar en toda la biblioteca")} placeholder={L("Search everything: a trick, an author, a word in your notes…", "Busca en todo: un juego, un autor, una palabra de tus notas…")} />
        {!searching && (
          <>
            <Choices value={kind} onChange={(k) => change({ kind: k })}
              options={KINDS.map((k) => ({ value: k, label: `${L(...KIND[k].many)} ${lib.items.filter((i) => i.kind === k).length}` }))} />
            {(tags.length > 0 || statuses(kind).length > 0) && lib.items.some((i) => i.kind === kind) && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {tags.length > 0 && <Select aria-label={L("Tag", "Etiqueta")} value={tag} onChange={(t) => change({ tag: t })} options={[{ value: "", label: L("Every audience and tag", "Todo público y etiqueta") }, ...tags.map((t) => ({ value: t, label: t }))]} />}
                {(kind === "routine" || kind === "trick") && <Select aria-label={L("Difficulty", "Dificultad")} value={level} onChange={(v) => change({ level: v })} options={[{ value: "", label: L("Any difficulty", "Cualquier dificultad") }, { value: "1", label: L(...LEVEL[1]) }, { value: "2", label: L("Up to medium", "Hasta media") }]} />}
                {statuses(kind).length > 0 && <Select aria-label={L("Status", "Estado")} value={status} onChange={(v) => change({ status: v })} options={[{ value: "", label: L("Any status", "Cualquier estado") }, ...statuses(kind).map((s) => ({ value: s, label: L(...STATUS[s]) }))]} />}
              </div>
            )}
          </>
        )}
      </div>

      {shown.length === 0 ? (
        <div className="rounded-2xl bg-surface p-8 text-center">
          <p className="mb-1 font-semibold">{searching || tag || level || status ? L("Nothing matches.", "No hay coincidencias.") : L("Nothing here yet.", "Aquí no hay nada todavía.")}</p>
          <p className="mx-auto max-w-prose text-muted">
            {kind === "book" && !searching ? L("Import your PDFs, or add a printed book by hand. Each book gets a short code, so writing “CC1 51” in any text links to page 51.", "Importa tus PDF, o añade a mano un libro en papel. Cada libro recibe un código corto: al escribir «CC1 51» en cualquier texto se enlaza la página 51.")
              : !lib.items.length ? L("You can also import a library file below.", "También puedes importar un archivo de biblioteca más abajo.") : null}
          </p>
        </div>
      ) : kind === "book" && !searching ? (
        <ul className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4 lg:grid-cols-5">{shown.map((b) => <BookCard key={b.id} book={b} />)}</ul>
      ) : (
        <ul className="divide-y divide-line rounded-2xl bg-surface px-5">{shown.map((i) => <Row key={i.id} item={i} showKind={searching} />)}</ul>
      )}

      <div className="mt-10 flex flex-wrap items-center gap-3 border-t border-line pt-5 text-sm text-muted">
        <span className="mr-auto max-w-prose">{hasAccount ? L("Your library syncs with the iPhone app when you sign in there with the same account. A library file is a backup of everything except the PDFs.", "Tu biblioteca se sincroniza con la app del iPhone al iniciar sesión allí con la misma cuenta. El archivo de biblioteca es una copia de todo menos los PDF.")
          : L("A library file carries everything except the PDFs, between the website and the iPhone or as a backup. The newer version of each entry is kept.", "El archivo de biblioteca lleva todo menos los PDF, entre la web y el iPhone o como copia. De cada entrada se queda la versión más reciente.")}</span>
        <Button size="sm" onClick={() => jsonInput.current?.click()}><Upload size={16} aria-hidden /> {L("Import library", "Importar biblioteca")}</Button>
        <Button size="sm" disabled={!lib.items.length} onClick={() => download("card-magic-library.json", exportLibrary(lib.items), "application/json")}><Download size={16} aria-hidden /> {L("Export library", "Exportar biblioteca")}</Button>
      </div>
    </div>
  );
}

function BookCard({ book }: { book: Item }) {
  const L = useL();
  const { lib, has, uploading } = useLibrary();
  const authors = (book.authors ?? []).map((a) => lib.byId.get(a)?.name).filter(Boolean).join(", ");
  return (
    <li>
      <Link href={itemUrl(book.id)} className="group block">
        <Cover book={book} className="transition group-hover:opacity-85" />
        <span className="mt-2.5 block font-semibold leading-snug">{book.name}</span>
        <span className="block text-sm text-muted">{authors}</span>
        <span className="mt-0.5 block text-sm text-muted">
          {[book.code, uploading.has(book.id) ? L("Saving online…", "Guardando en línea…") : has(book.id) ? "PDF" : L("No PDF", "Sin PDF"), book.status && L(...(STATUS[book.status] ?? ["", ""]))].filter(Boolean).join(" · ")}
        </span>
      </Link>
    </li>
  );
}
export function Row({ item, showKind, note }: { item: Item; showKind?: boolean; note?: string }) {
  const L = useL();
  const { lib } = useLibrary();
  const minutes = item.minutes ?? (item.steps ? item.steps.reduce((n, s) => n + (lib.byId.get(s.trick)?.minutes ?? 0), 0) : 0);
  const works = item.kind === "author" ? (lib.uses.get(item.id)?.length ?? 0) : 0;
  const meta = [showKind && L(...KIND[item.kind].one), note, minutes > 0 && `${minutes} min`, item.level && L(...LEVEL[item.level]), works > 0 && `${works} ${works === 1 ? L("entry", "entrada") : L("entries", "entradas")}`].filter(Boolean).join(" · ");
  return (
    <li>
      <Link href={itemUrl(item.id)} className="block py-3.5 hover:opacity-80">
        <span className="flex items-baseline justify-between gap-4">
          <span className="font-semibold">{item.name}{item.status === "ready" && <span className="ml-2 text-sm font-medium text-good">✓ {L(...STATUS.ready)}</span>}</span>
          <span className="tnum shrink-0 text-sm text-muted">{meta}</span>
        </span>
        <span className="mt-0.5 line-clamp-2 text-muted">{plainText(item.text?.[SUMMARY[item.kind]])}</span>
      </Link>
    </li>
  );
}
