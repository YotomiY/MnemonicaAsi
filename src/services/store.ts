"use client";
import { mergeConfig, type AppConfig } from "@/data/config";
import type { AcaanConfig } from "@/data/acaan";
import type { DeepPartial, Settings } from "@/data/settings";
import type { TrainingSession } from "@/modules/training/types";
import { supabaseBrowser } from "./supabase/client";

/** Where a person's data lives. The interface never knows which one it is using. */
export interface DataStore {
  loadSettings(): Promise<DeepPartial<Settings> | null>;
  saveSettings(s: Settings): Promise<void>;
  /** Oldest first. */
  loadSessions(): Promise<TrainingSession[]>;
  addSession(s: TrainingSession): Promise<void>;
  /** Training done or deleted on another device, given the sessions known here. null = nothing new. */
  refreshSessions?(known: TrainingSession[]): Promise<{ added: TrainingSession[]; gone: string[] } | null>;
  clearSessions(): Promise<void>;
  loadConfig(): Promise<AppConfig>;
  saveConfig<K extends keyof AppConfig>(key: K, value: AppConfig[K]): Promise<void>;
  loadAcaanDraft(): Promise<AcaanConfig | null>;
  saveAcaanDraft(c: AcaanConfig): Promise<void>;
}

function readJson<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null") as T | null;
  } catch {
    return null;
  }
}
const writeJson = (key: string, v: unknown) => localStorage.setItem(key, JSON.stringify(v));

/** Demo and local mode: everything stays in this browser. */
export function localStore(scope: "demo" | "local"): DataStore {
  const k = (name: string) => `cmts:${scope}:${name}`;
  const MAX_SESSIONS = 400;
  return {
    loadSettings: async () => readJson(k("settings")),
    saveSettings: async (s) => writeJson(k("settings"), s),
    loadSessions: async () => readJson<TrainingSession[]>(k("sessions")) ?? [],
    addSession: async (s) =>
      writeJson(k("sessions"), [...(readJson<TrainingSession[]>(k("sessions")) ?? []), s].slice(-MAX_SESSIONS)),
    clearSessions: async () => localStorage.removeItem(k("sessions")),
    // The demo always uses the built-in configuration, so an admin's ACAAN method is never exposed.
    loadConfig: async () => mergeConfig(scope === "local" ? (readJson<Partial<AppConfig>>(k("config")) ?? {}) : {}),
    saveConfig: async (key, value) => writeJson(k("config"), { ...readJson<object>(k("config")), [key]: value }),
    loadAcaanDraft: async () => readJson(k("draft_acaan")),
    saveAcaanDraft: async (c) => writeJson(k("draft_acaan"), c),
  };
}

interface SessionRow {
  id: string; module: TrainingSession["module"]; mode: string; started_at: string; duration_ms: number;
  total: number; correct: number; avg_ms: number; score: number; attempts: TrainingSession["attempts"];
}
const toRow = (s: TrainingSession): SessionRow => ({
  id: s.id, module: s.module, mode: s.mode, started_at: s.startedAt, duration_ms: s.durationMs,
  total: s.total, correct: s.correct, avg_ms: s.avgMs, score: s.score, attempts: s.attempts,
});
const fromRow = (r: SessionRow): TrainingSession => ({
  id: r.id, module: r.module, mode: r.mode, startedAt: r.started_at, durationMs: r.duration_ms,
  total: r.total, correct: r.correct, avgMs: r.avg_ms, score: r.score, attempts: r.attempts,
});
const must = <T,>({ data, error }: { data: T; error: { message: string } | null }): T => {
  if (error) throw new Error(error.message);
  return data;
};

const COLUMNS = "id, module, mode, started_at, duration_ms, total, correct, avg_ms, score, attempts";
/** Every session of one user, oldest first. Also used by the admin panel. */
export async function fetchSessions(userId: string): Promise<TrainingSession[]> {
  const PAGE = 500;
  const rows: SessionRow[] = [];
  for (let from = 0; ; from += PAGE) {
    const page = must(
      await supabaseBrowser().from("training_sessions")
        .select(COLUMNS)
        .eq("user_id", userId).order("started_at").order("id").range(from, from + PAGE - 1),
    ) as SessionRow[];
    rows.push(...page);
    if (page.length < PAGE) return rows.map(fromRow);
  }
}

/** Signed-in users. Sessions that fail to upload wait in the browser and are retried. */
export function cloudStore(userId: string): DataStore {
  const db = supabaseBrowser();
  const outboxKey = `cmts:outbox:${userId}`;
  /** Sessions seen on the server. One that was never there is still on its way, not deleted. */
  const confirmed = new Set<string>();
  const upload = async (s: TrainingSession) => {
    // ignoreDuplicates: a retry after a lost response must not fail or count twice.
    must(await db.from("training_sessions").upsert(toRow(s), { onConflict: "id", ignoreDuplicates: true }));
  };
  const saveKey = async (key: string, value: unknown) => {
    must(await db.from("app_config").upsert({ key, value, updated_at: new Date().toISOString() }));
  };
  return {
    loadSettings: async () => must(await db.from("user_settings").select("data").maybeSingle())?.data ?? null,
    saveSettings: async (s) => {
      must(await db.from("user_settings").upsert({ user_id: userId, data: s, updated_at: new Date().toISOString() }));
    },
    loadSessions: async () => {
      const waiting = readJson<TrainingSession[]>(outboxKey) ?? [];
      const failed: TrainingSession[] = [];
      for (const s of waiting) await upload(s).catch(() => failed.push(s));
      if (waiting.length) writeJson(outboxKey, failed);
      const online = await fetchSessions(userId);
      for (const s of online) confirmed.add(s.id);
      return [...online, ...failed];
    },
    refreshSessions: async (known) => {
      const PAGE = 1000, now = new Set<string>();
      for (let from = 0; ; from += PAGE) {
        const page = must(await db.from("training_sessions").select("id").eq("user_id", userId).order("id").range(from, from + PAGE - 1)) ?? [];
        for (const r of page) now.add(r.id);
        if (page.length < PAGE) break;
      }
      const have = new Set(known.map((s) => s.id)), missing = [...now].filter((id) => !have.has(id)), added: TrainingSession[] = [];
      for (let i = 0; i < missing.length; i += 50)
        added.push(...(must(await db.from("training_sessions").select(COLUMNS).in("id", missing.slice(i, i + 50))) as SessionRow[]).map(fromRow));
      const gone = known.filter((s) => confirmed.has(s.id) && !now.has(s.id)).map((s) => s.id);
      for (const id of now) confirmed.add(id);
      return added.length || gone.length ? { added, gone } : null;
    },
    addSession: async (s) => {
      try {
        await upload(s);
      } catch (e) {
        writeJson(outboxKey, [...(readJson<TrainingSession[]>(outboxKey) ?? []), s]);
        throw e;
      }
    },
    clearSessions: async () => {
      must(await db.from("training_sessions").delete().eq("user_id", userId));
      localStorage.removeItem(outboxKey);
    },
    loadConfig: async () => {
      const rows = must(await db.from("app_config").select("key, value").not("key", "like", "draft%")) ?? [];
      return mergeConfig(Object.fromEntries(rows.map((r) => [r.key, r.value])));
    },
    saveConfig: saveKey,
    loadAcaanDraft: async () =>
      must(await db.from("app_config").select("value").eq("key", "draft_acaan").maybeSingle())?.value ?? null,
    saveAcaanDraft: (c) => saveKey("draft_acaan", c),
  };
}
