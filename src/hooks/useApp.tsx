"use client";
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { DEFAULT_CONFIG, type AppConfig } from "@/data/config";
import { mergeSettings, type DeepPartial, type Settings } from "@/data/settings";
import { createEngine, type AcaanEngine } from "@/modules/acaan/rules";
import type { TrainingSession } from "@/modules/training/types";
import { cloudStore, localStore, type DataStore } from "@/services/store";
import { supabaseBrowser } from "@/services/supabase/client";
import type { Viewer } from "@/services/supabase/server";
import { LangContext } from "./useLang";
import { useRefresh } from "./useRefresh";

interface AppState {
  viewer: Viewer;
  settings: Settings;
  updateSettings(patch: DeepPartial<Settings>): void;
  displayName: string;
  saveDisplayName(name: string): Promise<void>;
  config: AppConfig;
  saveConfig<K extends keyof AppConfig>(key: K, value: AppConfig[K]): Promise<void>;
  acaan: AcaanEngine;
  /** Oldest first. */
  sessions: TrainingSession[];
  addSession(s: TrainingSession): void;
  clearSessions(): Promise<void>;
  store: DataStore;
}

const Ctx = createContext<AppState | null>(null);
export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error("useApp must be used inside AppProvider");
  return v;
}

/** Loads settings, configuration and history once, then keeps them in memory and in the store. */
export function AppProvider({ viewer, children }: { viewer: Viewer; children: React.ReactNode }) {
  const store = useMemo(() => (viewer.kind === "account" ? cloudStore(viewer.id) : localStore(viewer.kind)), [viewer.kind, viewer.id]);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [config, setConfig] = useState<AppConfig>(DEFAULT_CONFIG);
  const [sessions, setSessions] = useState<TrainingSession[]>([]);
  const [displayName, setDisplayName] = useState(viewer.displayName);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    Promise.all([store.loadConfig(), store.loadSettings(), store.loadSessions()])
      .then(([c, s, h]) => {
        if (!live) return;
        setConfig(c);
        const ui = JSON.parse(localStorage.getItem("cmts:ui") ?? "{}");
        // A language picked on the login page carries over until the person saves their own settings.
        setSettings(mergeSettings(c.global.defaults, s ?? (ui.lang ? { lang: ui.lang } : null)));
        setSessions(h);
        if (viewer.kind !== "account") setDisplayName(localStorage.getItem("cmts:name") ?? "");
      })
      .catch((e: Error) => live && setLoadError(e.message));
    return () => { live = false; };
  }, [store, viewer.kind, attempt]);

  // Interface preferences are mirrored locally so the next visit paints correctly at once.
  useEffect(() => {
    if (!settings) return;
    const d = document.documentElement;
    d.dataset.theme = settings.theme;
    d.lang = settings.lang;
    if (settings.animations) delete d.dataset.motion;
    else d.dataset.motion = "off";
    localStorage.setItem("cmts:ui", JSON.stringify({ theme: settings.theme, lang: settings.lang, motion: settings.animations }));
  }, [settings]);

  // Settings are saved shortly after the last change, or at once when the page is hidden.
  const pending = useRef<{ value: Settings; timer: ReturnType<typeof setTimeout> } | null>(null);
  const flush = useCallback(() => {
    const p = pending.current;
    if (!p) return;
    clearTimeout(p.timer);
    pending.current = null;
    store.saveSettings(p.value).catch((e: Error) => setWarning(`Settings not saved: ${e.message}`));
  }, [store]);
  useEffect(() => {
    const onHide = () => document.visibilityState === "hidden" && flush();
    document.addEventListener("visibilitychange", onHide);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      flush();
    };
  }, [flush]);

  useRefresh(async () => {
    const news = settings && (await store.refreshSessions?.(sessions));
    if (news) setSessions((h) => {
      const gone = new Set(news.gone), have = new Set(h.map((s) => s.id));
      return [...h.filter((s) => !gone.has(s.id)), ...news.added.filter((s) => !have.has(s.id))].sort((a, b) => Date.parse(a.startedAt) - Date.parse(b.startedAt));
    });
  });

  const acaan = useMemo(() => createEngine(config.acaan), [config.acaan]);

  if (loadError)
    return (
      <div className="grid min-h-dvh place-items-center p-6 text-center">
        <div>
          <p className="mb-1 font-semibold">Could not load your data · No se pudieron cargar tus datos</p>
          <p className="mb-5 text-sm text-muted">{loadError}</p>
          <button className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-accent-ink"
            onClick={() => { setLoadError(null); setAttempt((n) => n + 1); }}>
            Try again · Reintentar
          </button>
        </div>
      </div>
    );
  if (!settings)
    return (
      <div className="grid min-h-dvh place-items-center" role="status" aria-label="Loading">
        <div className="flex gap-3 text-3xl text-muted" aria-hidden>
          {["♠", "♥", "♦", "♣"].map((s, i) => (
            <span key={s} className="animate-pulse" style={{ animationDelay: `${i * 160}ms` }}>{s}</span>
          ))}
        </div>
      </div>
    );

  const value: AppState = {
    viewer, settings, config, sessions, acaan, store, displayName,
    updateSettings(patch) {
      const next = mergeSettings(pending.current?.value ?? settings, patch);
      setSettings(next);
      if (pending.current) clearTimeout(pending.current.timer);
      pending.current = { value: next, timer: setTimeout(flush, 500) };
    },
    async saveDisplayName(name) {
      const clean = name.trim().slice(0, 60);
      if (viewer.kind === "account") {
        const { error } = await supabaseBrowser().from("profiles").update({ display_name: clean }).eq("id", viewer.id);
        if (error) throw new Error(error.message);
      } else localStorage.setItem("cmts:name", clean);
      setDisplayName(clean);
    },
    async saveConfig(key, v) {
      await store.saveConfig(key, v);
      setConfig((c) => ({ ...c, [key]: v }));
    },
    addSession(s) {
      setSessions((h) => [...h, s]);
      store.addSession(s).catch(() =>
        setWarning(settings.lang === "es"
          ? "No se pudo guardar la sesión en el servidor. Queda en este navegador y se reintentará la próxima vez que abras la app."
          : "The session could not reach the server. It is kept in this browser and will be retried next time you open the app."));
    },
    async clearSessions() {
      await store.clearSessions();
      setSessions([]);
    },
  };

  return (
    <Ctx.Provider value={value}>
      <LangContext.Provider value={settings.lang}>
        {children}
        {warning && (
          <div role="alert" className="fixed inset-x-4 bottom-24 z-[60] mx-auto flex max-w-lg items-start gap-3 rounded-2xl border border-warn bg-raised p-4 text-sm md:bottom-6">
            <span className="flex-1">{warning}</span>
            <button className="font-semibold underline" onClick={() => setWarning(null)}>OK</button>
          </div>
        )}
      </LangContext.Provider>
    </Ctx.Provider>
  );
}
