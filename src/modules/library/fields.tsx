"use client";
import { BookMarked, X } from "lucide-react";
import { useId, useRef, useState } from "react";
import { Button, inputClass, Select, TextInput, cx } from "@/components/ui";
import { useL } from "@/hooks/useLang";
import type { Item, Ref } from "./model";
import { useLibrary } from "./useLibrary";

const useBooks = () => {
  const { lib } = useLibrary();
  return lib.items.filter((i) => i.kind === "book").sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
};
const number = (s: string) => (/^\d{1,4}$/.test(s) ? Number(s) : undefined);

/** Text box with a button that writes a book reference where the cursor is. */
export function TextArea({ value, onChange, label, rows = 5 }: { value: string; onChange(v: string): void; label: string; rows?: number }) {
  const L = useL();
  const id = useId(), box = useRef<HTMLTextAreaElement>(null);
  const books = useBooks().filter((b) => b.code);
  const [adding, setAdding] = useState(false), [code, setCode] = useState(""), [page, setPage] = useState("");
  const insert = () => {
    const text = `${code || books[0].code}${page ? ` ${page}` : ""}`, el = box.current!;
    const a = value.slice(0, el.selectionStart), b = value.slice(el.selectionEnd);
    onChange(`${a}${a && !/[\s(]$/.test(a) ? " " : ""}${text}${b && !/^[\s.,;:)]/.test(b) ? " " : ""}${b}`);
    setPage(""); setAdding(false); el.focus();
  };
  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        {books.length > 0 && <Button size="sm" variant="ghost" aria-expanded={adding} onClick={() => setAdding(!adding)}><BookMarked size={15} aria-hidden /> {L("Book reference", "Referencia a libro")}</Button>}
      </div>
      {adding && (
        <div className="mb-2 flex flex-wrap gap-2" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); insert(); } }}>
          <div className="min-w-48 flex-1"><Select aria-label={L("Book", "Libro")} value={code || books[0].code!} onChange={setCode} options={books.map((b) => ({ value: b.code!, label: `${b.code}  ${b.name}` }))} /></div>
          <TextInput aria-label={L("Page", "Página")} className="!w-24" inputMode="numeric" placeholder={L("Page", "Página")} value={page} onChange={(e) => setPage(e.target.value.replace(/\D/g, ""))} />
          <Button onClick={insert}>{L("Insert", "Insertar")}</Button>
        </div>
      )}
      <textarea id={id} ref={box} rows={rows} value={value} onChange={(e) => onChange(e.target.value)} className={cx(inputClass, "field-sizing-content leading-relaxed")} style={{ minHeight: `${rows * 1.6 + 1.4}rem` }} />
    </div>
  );
}

export function RefsField({ value, onChange }: { value: Ref[]; onChange(v: Ref[]): void }) {
  const L = useL();
  const books = useBooks();
  const set = (i: number, p: Partial<Ref>) => onChange(value.map((r, j) => (j === i ? { ...r, ...p } : r)));
  if (!books.length) return <p className="text-sm text-muted">{L("Add a book first, and you can point to its pages here.", "Añade antes un libro y podrás señalar sus páginas aquí.")}</p>;
  return (
    <div className="space-y-2">
      {value.map((r, i) => (
        <div key={i} className="flex flex-wrap items-center gap-2" data-testid="ref-row">
          <div className="min-w-48 flex-1"><Select aria-label={L("Book", "Libro")} value={r.book} onChange={(book) => set(i, { book })} options={books.map((b) => ({ value: b.id, label: b.name }))} /></div>
          <TextInput className="!w-24" inputMode="numeric" aria-label={L("Page", "Página")} placeholder={L("Page", "Página")} defaultValue={r.page ?? ""} onChange={(e) => set(i, { page: number(e.target.value) })} />
          <TextInput className="!w-24" inputMode="numeric" aria-label={L("To page", "Hasta la página")} placeholder={L("to", "hasta")} defaultValue={r.to ?? ""} onChange={(e) => set(i, { to: number(e.target.value) })} />
          <TextInput className="!w-36" aria-label={L("Chapter, if there is no page", "Capítulo, si no hay página")} placeholder={L("or ch. III", "o ch. III")} defaultValue={r.label ?? ""} onChange={(e) => set(i, { label: e.target.value.trim() || undefined })} />
          <Button size="sm" variant="ghost" aria-label={L("Remove reference", "Quitar referencia")} onClick={() => onChange(value.filter((_, j) => j !== i))}><X size={18} /></Button>
        </div>
      ))}
      <Button size="sm" onClick={() => onChange([...value, { book: value.at(-1)?.book ?? books[0].id }])}>{L("Add a page of a book", "Añadir una página de un libro")}</Button>
    </div>
  );
}

/** Type a name: known ones are offered, a new one is created when the entry is saved. */
export function NameAdder({ options, label, button, onAdd }: { options: Item[]; label: string; button: string; onAdd(name: string): void }) {
  const id = useId();
  const [name, setName] = useState("");
  const add = () => { if (name.trim()) { onAdd(name.trim()); setName(""); } };
  return (
    <div className="flex gap-2" onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}>
      <TextInput aria-label={label} placeholder={label} list={id} value={name} onChange={(e) => setName(e.target.value)} />
      <datalist id={id}>{options.map((o) => <option key={o.id} value={o.name} />)}</datalist>
      <Button disabled={!name.trim()} onClick={add}>{button}</Button>
    </div>
  );
}
