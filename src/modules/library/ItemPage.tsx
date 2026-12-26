"use client";
import { ArrowLeft, BookOpen, FileUp, Pencil, Timer, Trash2 } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Button, Choices, Notice, PageHeader, Panel } from "@/components/ui";
import { useL } from "@/hooks/useLang";
import { BookNotes } from "./BookNotes";
import { Cover } from "./Cover";
import { ImportBooks } from "./ImportBooks";
import { ItemEditor } from "./ItemEditor";
import { itemUrl, KIND, LEVEL, readUrl, refText, SECTION, statuses, STATUS } from "./labels";
import { Row } from "./LibraryPage";
import { blank, KINDS, SECTIONS, type Item, type Kind } from "./model";
import { Player, type Frame } from "./Player";
import { Blocks, plainText, RefLink, RichText } from "./RichText";
import { slides } from "./text";
import { useLibrary } from "./useLibrary";

const primaryLink = "inline-flex items-center gap-2 rounded-xl bg-accent px-4 py-2.5 font-semibold text-accent-ink hover:opacity-90";
export function Back({ href = "/library", children }: { href?: string; children?: React.ReactNode }) {
  const L = useL();
  return <Link href={href} className="mb-5 inline-flex items-center gap-2 text-sm font-medium text-muted hover:text-ink"><ArrowLeft size={17} aria-hidden /> {children ?? L("Library", "Biblioteca")}</Link>;
}

export function NewItemPage({ kind, book, page }: { kind: string; book?: string; page?: number }) {
  const router = useRouter();
  const { lib } = useLibrary();
  const k: Kind = KINDS.includes(kind as Kind) ? (kind as Kind) : "trick", source = book ? lib.byId.get(book) : undefined;
  const [start] = useState(() => blank(k, source && k !== "book" && k !== "author" ? { refs: [{ book: source.id, page }] } : {}));
  return <ItemEditor item={start} isNew onDone={(i) => router.replace(itemUrl(i.id))} onCancel={() => router.back()} />;
}

export function ItemPage({ id }: { id: string }) {
  const L = useL();
  const router = useRouter();
  const { lib, save, remove, has, online, detach, uploading, hasAccount } = useLibrary();
  const [editing, setEditing] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pdf, setPdf] = useState<File[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const item = lib.byId.get(id);
  if (!item) return <><Back /><Notice>{L("This entry no longer exists.", "Esta entrada ya no existe.")}</Notice></>;
  if (editing) return <ItemEditor item={item} onDone={() => { setEditing(false); scrollTo(0, 0); }} onCancel={() => setEditing(false)} />;

  const { kind } = item, uses = lib.uses.get(id) ?? [], mentions = lib.mentions.get(id) ?? [];
  const attempt = (p: Promise<unknown>) => { setError(null); p.catch((e: Error) => setError(e.message)); };
  const steps = (item.steps ?? []).map((s) => ({ ...s, item: lib.byId.get(s.trick) }));
  const minutes = item.minutes ?? steps.reduce((n, s) => n + (s.item?.minutes ?? 0), 0);
  const facts = [minutes > 0 && `${minutes} min`, item.level && L(LEVEL[item.level]), item.deck && `${L("Deck", "Baraja")}: ${item.deck}`,
    item.code && `${L("Code", "Código")}: ${item.code}`, item.publisher, item.year, item.pages && `${item.pages} ${L("PDF pages", "páginas en el PDF")}`, ...(item.tags ?? [])].filter(Boolean);
  const frames: Frame[] = kind === "routine" ? rehearsal(item, steps, L)
    : slides(item.text?.method ?? "").map((s) => ({ caption: [s.part, s.step && L(`Step ${s.step} of ${s.of}`, `Paso ${s.step} de ${s.of}`)].filter(Boolean).join(". "), body: <Blocks blocks={[s.block]} own={id} /> }));
  const canPlay = kind === "routine" ? steps.length > 0 : kind === "trick" && frames.length > 1;

  const first = SECTIONS[kind].filter((k) => k !== "ending" && k !== "notes" && item.text?.[k]);

  const erase = () => {
    const where = uses.length + mentions.length;
    if (confirm(L(`Delete “${item.name}”?${kind === "book" ? " Its PDF is deleted from this app too." : ""}${where ? ` ${where} other entries mention it.` : ""} This can't be undone.`,
      `¿Borrar «${item.name}»?${kind === "book" ? " También se borra su PDF de esta app." : ""}${where ? ` Otras ${where} entradas lo mencionan.` : ""} No se puede deshacer.`)))
      attempt(remove(item).then(() => router.replace("/library")));
  };

  return (
    <>
      <Back />
      <div className={kind === "book" ? "sm:flex sm:gap-7" : ""}>
        {kind === "book" && <div className="mb-5 w-32 shrink-0 sm:w-44"><Cover book={item} /></div>}
        <div className="min-w-0 flex-1">
          <PageHeader title={item.name} action={
            <div className="flex gap-2">
              <Button onClick={() => setEditing(true)}><Pencil size={17} aria-hidden /> {L("Edit", "Editar")}</Button>
              <Button variant="ghost" aria-label={L("Delete", "Borrar")} onClick={erase}><Trash2 size={18} /></Button>
            </div>
          }>
            {[L(KIND[kind].one), ...facts].join(" · ")}
          </PageHeader>
          <div className="-mt-3 mb-6 space-y-4">
            {(item.authors ?? []).length > 0 && <p>{L("By", "De")} {item.authors!.map((a, i) => <span key={a}>{i > 0 && ", "}<Link className="font-medium underline decoration-muted underline-offset-4" href={itemUrl(a)}>{lib.byId.get(a)?.name ?? "?"}</Link></span>)}</p>}
            {(item.refs ?? []).length > 0 && <p>{L("From", "De")} {item.refs!.map((r, i) => <span key={i}>{i > 0 && "; "}<RefLink value={r} /></span>)}</p>}
            {item.url && <p><a className="font-medium underline decoration-muted underline-offset-4" href={item.url} target="_blank" rel="noreferrer">{kind === "book" ? L("See it online", "Ver en internet") : new URL(item.url).hostname}</a></p>}
            {statuses(kind).length > 0 && <Choices value={item.status ?? ""} onChange={(s) => attempt(save({ ...item, status: item.status === s ? undefined : s }))} options={statuses(kind).map((s) => ({ value: s, label: L(STATUS[s]) }))} />}
            {error && <Notice tone="bad">{error}</Notice>}
            {kind === "book" && (
              <div className="flex flex-wrap items-center gap-3">
                {has(id) ? <Link className={primaryLink} href={readUrl({ book: id })}><BookOpen size={18} aria-hidden /> {L("Read", "Leer")}</Link>
                  : <Button variant="primary" onClick={() => input.current?.click()}><FileUp size={18} aria-hidden /> {L("Add its PDF", "Añadir su PDF")}</Button>}
                {has(id) && <Button variant="ghost" size="sm" onClick={() => input.current?.click()}>{L("Replace PDF", "Cambiar PDF")}</Button>}
                {has(id) && <Button variant="ghost" size="sm" onClick={() => confirm(L("Remove the PDF from this app? The entry and its notes stay.", "¿Quitar el PDF de esta app? La entrada y sus notas se quedan.")) && attempt(detach(item))}>{L("Remove PDF", "Quitar PDF")}</Button>}
                <input ref={input} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => { setPdf([...(e.target.files ?? [])]); e.target.value = ""; }} />
                {has(id) && <span className="text-sm text-muted">{uploading.has(id) ? L("Saving online…", "Guardando en línea…") : online(id) ? L("Saved in your account, for all your devices.", "Guardado en tu cuenta, para todos tus dispositivos.") : hasAccount ? L("On this device only.", "Solo en este dispositivo.") : L("Stored in this browser.", "Guardado en este navegador.")}</span>}
              </div>
            )}
            {canPlay && <Button variant="primary" onClick={() => setPlaying(true)}>{kind === "routine" ? <><Timer size={18} aria-hidden /> {L("Rehearse with a timer", "Ensayar con cronómetro")}</> : L("One step at a time", "Paso a paso")}</Button>}
          </div>
        </div>
      </div>
      {pdf.length > 0 && <ImportBooks key={pdf[0].name + pdf[0].size} files={pdf} into={id} onDone={() => setPdf([])} />}

      <div className="space-y-5">
        {kind === "routine" ? first.length > 0 && (
          <Panel><div className="grid gap-x-10 gap-y-6 lg:grid-cols-2">{first.map((k) => <div key={k}><h2 className="mb-2 text-lg">{L(SECTION[k])}</h2><RichText text={item.text![k]} own={id} /></div>)}</div></Panel>
        ) : first.map((k) => <Section key={k} item={item} k={k} />)}
        {kind === "routine" && (
          <Panel title={L("The tricks", "Los juegos")}>
            {steps.length === 0 && <p className="text-muted">{L("Edit the routine to add its tricks.", "Edita la rutina para añadir sus juegos.")}</p>}
            <ol className="space-y-5">
              {steps.map((s, i) => (
                <li key={i}>
                  <div className="flex gap-4">
                    <span className="tnum w-12 shrink-0 text-center"><span className="block text-2xl font-semibold leading-none">{s.item?.minutes ?? "–"}</span><span className="text-xs text-muted">min</span></span>
                    <div className="min-w-0">
                      {s.act && <span className="block text-sm text-muted">{s.act}</span>}
                      {s.item ? <Link href={itemUrl(s.trick)} className="text-lg font-semibold underline decoration-line underline-offset-4 hover:decoration-ink">{s.item.name}</Link> : <span className="text-muted">{L("Deleted trick", "Juego borrado")}</span>}
                      <p className="text-muted">{plainText(s.item?.text?.effect)}</p>
                    </div>
                  </div>
                  {s.link && i < steps.length - 1 && <div className="ml-6 mt-4 border-l-2 border-line pl-9"><RichText text={s.link} own={id} /></div>}
                </li>
              ))}
            </ol>
          </Panel>
        )}
        {["ending", "notes"].filter((k) => SECTIONS[kind].includes(k) && item.text?.[k]).map((k) => <Section key={k} item={item} k={k} />)}
        {kind === "book" && <BookNotes book={item} />}
        {(item.contents ?? []).length > 0 && (
          <Panel title={L("Contents", "Índice")}>
            <ul className="columns-1 gap-8 sm:columns-2">{item.contents!.map((c, i) => <li key={i} className="break-inside-avoid py-1"><Link className="hover:underline" href={`/library/${encodeURIComponent(id)}/read?sheet=${c.sheet}`}>{c.title}</Link></li>)}</ul>
          </Panel>
        )}
        {mentions.length > 0 && (
          <Panel title={L("Referenced in", "Aparece en")}>
            <ul className="space-y-1.5">
              {mentions.map((m, i) => (
                <li key={i} className="flex gap-4">
                  <Link className="tnum w-28 shrink-0 text-muted underline decoration-line underline-offset-4 hover:text-ink" href={readUrl(m.ref)}>{refText(L, m.ref, item).replace(`${item.name}, `, "").replace(item.name, L("Whole book", "Todo el libro"))}</Link>
                  <Link className="font-medium hover:underline" href={itemUrl(m.item.id)}>{m.item.name}</Link>
                </li>
              ))}
            </ul>
          </Panel>
        )}
        {uses.length > 0 && (
          <Panel title={kind === "author" ? L("Works", "Obras") : L("Used in", "Se usa en")}>
            <ul className="-my-3 divide-y divide-line">{uses.map((u) => <Row key={u.id} item={u} showKind />)}</ul>
          </Panel>
        )}
      </div>
      {playing && <Player title={item.name} frames={frames} timed={kind === "routine"} onClose={() => setPlaying(false)} />}
    </>
  );
}

function Section({ item, k }: { item: Item; k: string }) {
  const L = useL();
  return <Panel title={L(SECTION[k])}><RichText text={item.text![k]} own={item.id} /></Panel>;
}

function rehearsal(item: Item, steps: { link?: string; item?: Item }[], L: (en: string, es: string) => string): Frame[] {
  const total = steps.reduce((n, s) => n + (s.item?.minutes ?? 0), 0), by = (m: number) => (m ? L(`Finish by ${m}:00`, `Termina en ${m}:00`) : undefined);
  const say = item.text?.open ?? item.text?.story, out: Frame[] = [];
  if (say) out.push({ caption: item.text?.open ? L("Your first words", "Tus primeras palabras") : L("The story", "La historia"), body: <RichText text={say} own={item.id} />, plan: total ? L(`${total} minutes in all`, `${total} minutos en total`) : undefined });
  let m = 0;
  steps.forEach((s, i) => {
    m += s.item?.minutes ?? 0;
    out.push({
      caption: L(`Trick ${i + 1} of ${steps.length}`, `Juego ${i + 1} de ${steps.length}`) + (s.item?.minutes ? `, ${s.item.minutes} min` : ""), plan: by(m),
      body: <><p className="display mb-3">{s.item?.name ?? "?"}</p><div className="text-xl">{s.item?.text?.effect && <RichText text={s.item.text.effect} />}{s.link && i < steps.length - 1 && <div className="mt-5 text-muted"><RichText text={s.link} /></div>}</div></>,
    });
  });
  if (item.text?.ending) out.push({ caption: L("Ending", "Final"), body: <RichText text={item.text.ending} own={item.id} />, plan: by(m) });
  return out;
}
