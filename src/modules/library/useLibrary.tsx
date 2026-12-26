"use client";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Button, Notice } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { libraryStore, MAX_ONLINE } from "./db";
import type { Item } from "./model";
import { createLibrary, type Library } from "./text";

interface State {
  lib: Library;
  /** Stamps and stores. Rejects when it could not be stored, and then nothing changes. */
  save(...items: Item[]): Promise<void>;
  /** Stores items as they are, for imports. */
  put(items: Item[]): Promise<void>;
  remove(item: Item): Promise<void>;
  has(id: string): boolean;
  /** This device first, then the account. */
  file(book: Item): Promise<Blob | null>;
  attach(book: Item, file: Blob): Promise<void>;
  detach(book: Item): Promise<void>;
  uploading: Set<string>;
  hasAccount: boolean;
}
const Ctx = createContext<State | null>(null);
export function useLibrary(): State {
  const v = useContext(Ctx);
  if (!v) throw new Error("useLibrary must be used inside LibraryProvider");
  return v;
}

export function LibraryProvider({ children }: { children: React.ReactNode }) {
  const L = useL();
  const { viewer } = useApp();
  const [store] = useState(() => (typeof window === "undefined" ? null : libraryStore(viewer)));
  const [items, setItems] = useState<Item[] | null>(null);
  const [files, setFiles] = useState<Set<string>>(new Set());
  const [uploading, setUploading] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.all([store!.load(), store!.localFiles()]).then(
      ([i, f]) => { if (live) { setItems(i); setFiles(new Set(f)); } },
      (e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [store, attempt]);
  const latest = useRef<Item[]>([]);
  useEffect(() => { latest.current = items ?? []; }, [items]);
  const lib = useMemo(() => createLibrary(items ?? []), [items]);

  if (error)
    return (
      <Notice tone="bad">
        <p className="mb-3">{L("Your library could not be loaded.", "No se pudo cargar tu biblioteca.")} {error}
          {/library_items|schema cache/.test(error) && L(" The database needs supabase/migrations/0002_library.sql: run it in Supabase → SQL Editor.", " A la base de datos le falta supabase/migrations/0002_library.sql: ejecútalo en Supabase → SQL Editor.")}</p>
        <Button size="sm" onClick={() => { setError(null); setAttempt((n) => n + 1); }}>{L("Try again", "Reintentar")}</Button>
      </Notice>
    );
  if (!items || !store) return <p role="status" className="text-muted">{L("Opening your library…", "Abriendo tu biblioteca…")}</p>;

  const put = async (list: Item[]) => {
    if (!list.length) return;
    await store.save(list);
    setItems((old) => { const m = new Map(old!.map((i) => [i.id, i])); for (const i of list) m.set(i.id, i); return [...m.values()]; });
  };
  const mark = (id: string, on: boolean) => setUploading((s) => { const n = new Set(s); if (on) n.add(id); else n.delete(id); return n; });
  /** Changes one flag of the current copy, which may have been edited during a long upload. */
  const flag = (id: string, online: boolean) => {
    const now = latest.current.find((i) => i.id === id);
    return now ? put([{ ...now, online: online || undefined }]) : Promise.resolve();
  };
  const value: State = {
    lib, put, uploading, hasAccount: !!store.cloud,
    has: (id) => files.has(id) || !!lib.byId.get(id)?.online,
    save: (...list) => { const updatedAt = new Date().toISOString(); return put(list.map((i) => ({ ...i, updatedAt }))); },
    async remove(item) {
      await store.remove(item.id);
      if (item.kind === "book") {
        await store.dropFile(item.id);
        if (item.online) await store.cloud?.remove(item.id);
      }
      setFiles((f) => { const n = new Set(f); n.delete(item.id); return n; });
      setItems((old) => old!.filter((i) => i.id !== item.id));
    },
    async file(book) {
      const local = await store.file(book.id);
      if (local || !book.online || !store.cloud) return local;
      const got = await store.cloud.download(book.id);
      await store.keepFile(book.id, got).then(() => setFiles((f) => new Set(f).add(book.id)), () => {});
      return got;
    },
    async attach(book, file) {
      await store.keepFile(book.id, file);
      setFiles((f) => new Set(f).add(book.id));
      if (!store.cloud) return;
      if (file.size > MAX_ONLINE) {
        if (book.online) { await store.cloud.remove(book.id); await flag(book.id, false); }
        setWarning(L(`“${book.name}” is over 50 MB, so it stays on this device only.`, `«${book.name}» pasa de 50 MB, así que se queda solo en este dispositivo.`));
        return;
      }
      // Uploads in the background; the book can be read meanwhile.
      mark(book.id, true);
      store.cloud.upload(book.id, file)
        .then(() => flag(book.id, true), (e: Error) => setWarning(L(`“${book.name}” is on this device but could not be stored online: `, `«${book.name}» está en este dispositivo, pero no se pudo guardar en línea: `) + e.message))
        .finally(() => mark(book.id, false));
    },
    async detach(book) {
      if (book.online) { await store.cloud?.remove(book.id); await flag(book.id, false); }
      await store.dropFile(book.id);
      setFiles((f) => { const n = new Set(f); n.delete(book.id); return n; });
    },
  };
  return (
    <Ctx.Provider value={value}>
      {warning && <div className="mb-5"><Notice tone="warn"><div className="flex gap-3"><span className="flex-1">{warning}</span><button className="font-semibold underline" onClick={() => setWarning(null)}>OK</button></div></Notice></div>}
      {children}
    </Ctx.Provider>
  );
}
