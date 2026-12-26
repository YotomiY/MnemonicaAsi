"use client";
import { Trash2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { Button, Panel, TextInput } from "@/components/ui";
import { useL } from "@/hooks/useLang";
import { TextArea } from "./fields";
import { readUrl } from "./labels";
import { newId, type Item } from "./model";
import { RichText } from "./RichText";
import { useLibrary } from "./useLibrary";

/** Notes on a book. In the reader, `pages` limits them to the open page and new ones land there. */
export function BookNotes({ book, pages }: { book: Item; pages?: number[] }) {
  const L = useL();
  const { save, lib } = useLibrary();
  const [text, setText] = useState(""), [page, setPage] = useState("");
  const [error, setError] = useState<string | null>(null);
  const marks = [...(book.marks ?? [])].filter((m) => !pages || (m.page !== undefined && pages.includes(m.page))).sort((a, b) => (a.page ?? 0) - (b.page ?? 0));
  // Read again at the moment of saving, so nothing written meanwhile is lost.
  const store = (change: (m: NonNullable<Item["marks"]>) => NonNullable<Item["marks"]>) => {
    const now = lib.byId.get(book.id)!, next = change(now.marks ?? []);
    setError(null);
    return save({ ...now, marks: next.length ? next : undefined });
  };
  const add = () => store((m) => [...m, { id: newId(), page: pages?.[0] ?? (Number(page) || undefined), text: text.trim() }]).then(() => { setText(""); setPage(""); }, (e: Error) => setError(e.message));
  return (
    <Panel title={pages ? L("Notes on this page", "Notas de esta página") : L("My notes", "Mis notas")}>
      {marks.length > 0 && (
        <ul className="mb-5 divide-y divide-line">
          {marks.map((m) => (
            <li key={m.id} className="flex items-start gap-3 py-3 first:pt-0">
              <div className="min-w-0 flex-1">
                {!pages && m.page !== undefined && <Link className="text-sm font-medium text-muted underline underline-offset-4" href={readUrl({ book: book.id, page: m.page })}>{L("Page", "Página")} {m.page}</Link>}
                <RichText text={m.text} own={book.id} />
              </div>
              <Button size="sm" variant="ghost" aria-label={L("Delete note", "Borrar nota")} onClick={() => confirm(L("Delete this note?", "¿Borrar esta nota?")) && void store((l) => l.filter((x) => x.id !== m.id)).catch((e: Error) => setError(e.message))}><Trash2 size={16} /></Button>
            </li>
          ))}
        </ul>
      )}
      <TextArea label={L("New note", "Nueva nota")} rows={2} value={text} onChange={setText} />
      <div className="mt-2 flex gap-2">
        {!pages && <TextInput className="!w-40" inputMode="numeric" aria-label={L("Page of the note", "Página de la nota")} placeholder={L("Page (optional)", "Página (opcional)")} value={page} onChange={(e) => setPage(e.target.value.replace(/\D/g, ""))} />}
        <Button disabled={!text.trim()} onClick={() => void add()}>{L("Add note", "Añadir nota")}</Button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-bad">{L("Not saved: ", "No se guardó: ")}{error}</p>}
    </Panel>
  );
}
