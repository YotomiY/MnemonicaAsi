"use client";
import { createContext, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Button, Notice } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { useRefresh } from "@/hooks/useRefresh";
import { libraryStore, MAX_ONLINE } from "./db";
import { stampAfter, type Item } from "./model";
import { createLibrary, type Library } from "./text";

interface State {
  lib: Library;
  /** Stamps and stores. Rejects when it could not be stored, and then nothing changes. */
  save(...items: Item[]): Promise<void>;
  /** Stores items as they are, for imports. */
  put(items: Item[]): Promise<void>;
  remove(item: Item): Promise<void>;
  has(id: string): boolean;
  /** In the account, for every device. */
  online(id: string): boolean;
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
  const [cloudFiles, setCloudFiles] = useState<Map<string, string>>(new Map());
  const [uploading, setUploading] = useState<Set<string>>(new Set());
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let live = true;
    Promise.all([store!.load(), store!.localFiles(), store!.cloud?.list() ?? new Map<string, string>()]).then(
      ([i, f, c]) => { if (live) { setItems(i); setFiles(new Set(f)); setCloudFiles(c); } },
      (e: Error) => live && setError(e.message));
    return () => { live = false; };
  }, [store, attempt]);
  const latest = useRef<Item[]>([]);
  useEffect(() => { latest.current = items ?? []; }, [items]);
  useRefresh(async () => {
    if (!items || !store?.cloud) return;
    const known = new Map(items.map((i) => [i.id, i.updatedAt]));
    const [{ changed, gone }, c] = await Promise.all([store.cloud.changes(known), store.cloud.list()]);
    setCloudFiles(c);
    if (!changed.length && !gone.length) return;
    const dropped = gone.filter((id) => files.has(id) && latest.current.find((i) => i.id === id)?.updatedAt === known.get(id));
    for (const id of dropped) await store.dropFile(id);
    if (dropped.length) setFiles((f) => { const n = new Set(f); for (const id of dropped) n.delete(id); return n; });
    // Anything saved here in the meantime stays.
    setItems((old) => {
      const m = new Map(old!.map((i) => [i.id, i]));
      for (const id of gone) if (m.get(id)?.updatedAt === known.get(id)) m.delete(id);
      for (const i of changed) if (!m.has(i.id) ? !known.has(i.id) : i.updatedAt > m.get(i.id)!.updatedAt) m.set(i.id, i);
      return [...m.values()];
    });
  });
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
  const offline = (id: string) => setCloudFiles((m) => { const n = new Map(m); n.delete(id); return n; });
  const value: State = {
    lib, put, uploading, hasAccount: !!store.cloud,
    has: (id) => files.has(id) || cloudFiles.has(id), online: (id) => cloudFiles.has(id),
    save: (...list) => { const now = Date.now(); return put(list.map((i) => ({ ...i, updatedAt: stampAfter(latest.current.find((o) => o.id === i.id)?.updatedAt, now) }))); },
    async remove(item) {
      await store.remove(item.id);
      if (item.kind === "book") {
        await store.dropFile(item.id);
        if (cloudFiles.has(item.id)) { await store.cloud?.remove(item.id); offline(item.id); }
      }
      setFiles((f) => { const n = new Set(f); n.delete(item.id); return n; });
      setItems((old) => old!.filter((i) => i.id !== item.id));
    },
    async file(book) {
      const local = await store.file(book.id), version = cloudFiles.get(book.id), { cloud } = store;
      // A copy from before the PDF was replaced on another device is downloaded again.
      if (!cloud || !version || (local && (uploading.has(book.id) || cloud.kept(book.id) === version))) return local;
      try {
        const got = await cloud.download(book.id);
        await store.keepFile(book.id, got).then(() => { cloud.keep(book.id, version); setFiles((f) => new Set(f).add(book.id)); }, () => {});
        return got;
      } catch (e) { if (local) return local; throw e; }
    },
    async attach(book, file) {
      await store.keepFile(book.id, file);
      setFiles((f) => new Set(f).add(book.id));
      if (!store.cloud) return;
      if (file.size > MAX_ONLINE) {
        if (cloudFiles.has(book.id)) { await store.cloud.remove(book.id); offline(book.id); }
        setWarning(L(`“${book.name}” is over 50 MB, so it stays on this device only.`, `«${book.name}» pasa de 50 MB, así que se queda solo en este dispositivo.`));
        return;
      }
      // Uploads in the background; the book can be read meanwhile.
      mark(book.id, true);
      const { cloud } = store;
      cloud.upload(book.id, file)
        .then(async () => { const c = await cloud.list(); cloud.keep(book.id, c.get(book.id)); setCloudFiles(c); })
        .catch((e: Error) => setWarning(L(`“${book.name}” is on this device but could not be stored online: `, `«${book.name}» está en este dispositivo, pero no se pudo guardar en línea: `) + e.message))
        .finally(() => mark(book.id, false));
    },
    async detach(book) {
      if (cloudFiles.has(book.id)) { await store.cloud?.remove(book.id); offline(book.id); }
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
