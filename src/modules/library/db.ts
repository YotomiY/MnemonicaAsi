"use client";
import { supabaseBrowser } from "@/services/supabase/client";
import type { Viewer } from "@/services/supabase/server";
import { cleanItem, type Item } from "./model";

/** The most the free Supabase plan accepts per file. */
export const MAX_ONLINE = 50 * 1024 * 1024;

let opening: Promise<IDBDatabase> | null = null;
const open = () => (opening ??= new Promise((resolve, reject) => {
  const q = indexedDB.open("cmts-library", 1);
  q.onupgradeneeded = () => { q.result.createObjectStore("items"); q.result.createObjectStore("files"); };
  q.onsuccess = () => resolve(q.result);
  q.onerror = () => { opening = null; reject(q.error); };
}));
async function run<T>(name: "items" | "files", mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T> {
  const db = await open();
  return new Promise((resolve, reject) => {
    const t = db.transaction(name, mode), q = f(t.objectStore(name));
    t.oncomplete = () => resolve((q as IDBRequest<T>)?.result);
    t.onerror = t.onabort = () => reject(t.error);
  });
}

export interface LibraryStore {
  load(): Promise<Item[]>;
  save(items: Item[]): Promise<void>;
  remove(id: string): Promise<void>;
  /** Books whose PDF is on this device. */
  localFiles(): Promise<string[]>;
  file(id: string): Promise<Blob | null>;
  keepFile(id: string, f: Blob): Promise<void>;
  dropFile(id: string): Promise<void>;
  /** Only with an account. */
  cloud: null | {
    /** The PDFs in the account, each with a version that changes when the file does. */
    list(): Promise<Map<string, string>>;
    upload(id: string, f: Blob): Promise<void>; download(id: string): Promise<Blob>; remove(id: string): Promise<void>;
    /** Which version the copy on this device is. */
    kept(id: string): string | undefined; keep(id: string, version: string | undefined): void;
    /** What other devices changed or deleted, given the time of each known item. */
    changes(known: Map<string, string>): Promise<{ changed: Item[]; gone: string[] }>;
  };
}

/** PDFs always stay on the device. With an account, items live in the database and PDFs are also stored online. */
export function libraryStore(viewer: Viewer): LibraryStore {
  const scope = viewer.kind === "account" ? viewer.id : viewer.kind;
  const key = (id: string) => `${scope}/${id}`;
  const mine = IDBKeyRange.bound(`${scope}/`, `${scope}/\uffff`);
  const files = {
    localFiles: async () => (await run("files", "readonly", (s) => s.getAllKeys(mine))).map((k) => String(k).slice(scope.length + 1)),
    file: async (id: string) => (await run("files", "readonly", (s) => s.get(key(id)) as IDBRequest<Blob | undefined>)) ?? null,
    keepFile: async (id: string, f: Blob) => {
      await run("files", "readwrite", (s) => s.put(f, key(id)));
      // Asks the browser not to clear the books when space runs low.
      void navigator.storage?.persist?.().catch(() => {});
    },
    dropFile: async (id: string) => { await run("files", "readwrite", (s) => s.delete(key(id))); },
  };
  if (viewer.kind !== "account")
    return {
      ...files, cloud: null,
      load: async () => (await run("items", "readonly", (s) => s.getAll(mine) as IDBRequest<unknown[]>)).map(cleanItem).filter((x): x is Item => !!x),
      save: async (items) => { await run("items", "readwrite", (s) => { for (const i of items) s.put(i, key(i.id)); }); },
      remove: async (id) => { await run("items", "readwrite", (s) => s.delete(key(id))); },
    };

  const db = supabaseBrowser(), bucket = db.storage.from("books"), path = (id: string) => `${viewer.id}/${id}.pdf`;
  const must = <T,>({ data, error }: { data: T; error: { message: string } | null }): T => { if (error) throw new Error(error.message); return data; };
  const versions = `cmts:pdf-versions:${viewer.id}`;
  const kept = (): Record<string, string> => { try { return JSON.parse(localStorage.getItem(versions) ?? "{}"); } catch { return {}; } };
  return {
    ...files,
    load: async () => {
      const PAGE = 500, out: Item[] = [];
      for (let from = 0; ; from += PAGE) {
        const rows = must(await db.from("library_items").select("data").order("id").range(from, from + PAGE - 1)) ?? [];
        for (const r of rows) { const i = cleanItem(r.data); if (i) out.push(i); }
        if (rows.length < PAGE) return out;
      }
    },
    save: async (items) => {
      for (let i = 0; i < items.length; i += 100)
        must(await db.from("library_items").upsert(items.slice(i, i + 100).map((x) => ({ user_id: viewer.id, id: x.id, data: x, updated_at: x.updatedAt }))));
    },
    remove: async (id) => { must(await db.from("library_items").delete().eq("user_id", viewer.id).eq("id", id)); },
    cloud: {
      list: async () => {
        const PAGE = 1000, out = new Map<string, string>();
        for (let offset = 0; ; offset += PAGE) {
          const page = must(await bucket.list(viewer.id, { limit: PAGE, offset })) ?? [];
          for (const f of page) if (f.name.endsWith(".pdf")) out.set(f.name.slice(0, -4), String(f.metadata?.eTag ?? f.updated_at));
          if (page.length < PAGE) return out;
        }
      },
      kept: (id) => kept()[id],
      keep: (id, version) => localStorage.setItem(versions, JSON.stringify({ ...kept(), [id]: version })),
      changes: async (known) => {
        const PAGE = 1000, now = new Map<string, string>();
        for (let from = 0; ; from += PAGE) {
          const rows = must(await db.from("library_items").select("id, at:data->>updatedAt").order("id").range(from, from + PAGE - 1)) as { id: string; at: string }[] ?? [];
          for (const r of rows) now.set(r.id, r.at);
          if (rows.length < PAGE) break;
        }
        const ids = [...now].filter(([id, at]) => known.get(id) !== at).map(([id]) => id), changed: Item[] = [];
        for (let i = 0; i < ids.length; i += 50)
          for (const r of must(await db.from("library_items").select("data").in("id", ids.slice(i, i + 50))) ?? []) { const x = cleanItem(r.data); if (x) changed.push(x); }
        return { changed, gone: [...known.keys()].filter((id) => !now.has(id)) };
      },
      upload: async (id, f) => { must(await bucket.upload(path(id), f, { upsert: true, contentType: "application/pdf" })); },
      download: async (id) => must(await bucket.download(path(id)))!,
      remove: async (id) => { must(await bucket.remove([path(id)])); },
    },
  };
}
