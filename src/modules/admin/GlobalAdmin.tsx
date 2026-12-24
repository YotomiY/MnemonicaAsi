"use client";
import { useEffect, useState } from "react";
import { Button, Choices, Field, Group, NumberInput, Panel, pct, Stat, Toggle } from "@/components/ui";
import type { GlobalConfig } from "@/data/config";
import { mergeSettings, MODULES, type AcaanMode, type DeepPartial, type MnemonicaMode, type Settings } from "@/data/settings";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { useDifficultyLabels } from "@/modules/settings/SharedFields";
import { MODE_LABEL, MODULE_LABEL } from "@/modules/statistics/labels";
import { listUsers, type AdminUser } from "@/services/admin";
import { formatDuration } from "@/utils/time";
import { useSave } from "./useSave";

function Usage() {
  const L = useL();
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [now] = useState(() => Date.now());
  useEffect(() => { listUsers().then(setUsers, () => setUsers([])); }, []);
  if (!users) return null;
  const sum = (f: (u: AdminUser) => number) => users.reduce((n, u) => n + f(u), 0);
  const week = users.filter((u) => u.last_active && now - Date.parse(u.last_active) < 7 * 864e5).length;
  const ex = sum((u) => u.exercises);
  return (
    <Panel title={L("Platform usage", "Uso de la plataforma")}>
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
        <Stat label={L("Users", "Usuarios")} value={users.length} />
        <Stat label={L("Trained this week", "Entrenaron esta semana")} value={week} />
        <Stat label={L("Sessions", "Sesiones")} value={sum((u) => u.sessions).toLocaleString()} />
        <Stat label={L("Exercises", "Ejercicios")} value={ex.toLocaleString()} note={pct(ex ? sum((u) => u.correct) / ex : null)} />
        <Stat label={L("Training time", "Tiempo entrenado")} value={formatDuration(sum((u) => u.duration_ms))} />
      </div>
    </Panel>
  );
}

export function GlobalAdmin() {
  const L = useL();
  const { config, saveConfig, viewer } = useApp();
  const { busy, result, run } = useSave();
  const levels = useDifficultyLabels();
  const [g, setG] = useState<GlobalConfig>(config.global);
  const d = mergeSettings(g.defaults);
  const setDefault = (p: DeepPartial<Settings>) => setG({ ...g, defaults: { ...g.defaults, ...p } });
  const dirty = JSON.stringify(g) !== JSON.stringify(config.global);
  const flip = <K extends "modules" | "mnemonicaModes" | "acaanModes">(key: K, id: keyof GlobalConfig[K]) => {
    const next = { ...g[key], [id]: !g[key][id] };
    if (Object.values(next).some(Boolean)) setG({ ...g, [key]: next });
  };
  const on = <T extends string>(r: Record<T, boolean>) => (Object.keys(r) as T[]).filter((k) => r[k]);

  return (
    <div className="space-y-5">
      {viewer.kind === "account" && <Usage />}
      <Panel title={L("Available training", "Entrenamientos disponibles")}>
        <div className="space-y-5">
          <Group label={L("Modules", "Módulos")}><Choices value={on(g.modules)} options={MODULES.map((m) => ({ value: m, label: L(MODULE_LABEL[m]) }))} onChange={(m) => flip("modules", m)} /></Group>
          <Group label={L("Mnemonica exercises", "Ejercicios de Mnemónica")}><Choices value={on(g.mnemonicaModes)} options={(Object.keys(g.mnemonicaModes) as MnemonicaMode[]).map((m) => ({ value: m, label: L(MODE_LABEL[m]) }))} onChange={(m) => flip("mnemonicaModes", m)} /></Group>
          <Group label={L("ACAAN modes", "Modos de ACAAN")}><Choices value={on(g.acaanModes)} options={(Object.keys(g.acaanModes) as AcaanMode[]).map((m) => ({ value: m, label: L(MODE_LABEL[m]) }))} onChange={(m) => flip("acaanModes", m)} /></Group>
        </div>
      </Panel>
      <Panel title={L("Starting settings for new users", "Ajustes iniciales de los usuarios nuevos")}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Group label={L("Language", "Idioma")}><Choices value={d.lang} onChange={(lang) => setDefault({ lang })} options={[{ value: "en", label: "English" }, { value: "es", label: "Español" }]} /></Group>
          <Group label={L("Difficulty", "Dificultad")}><Choices value={d.difficulty} onChange={(difficulty) => setDefault({ difficulty })} options={(["easy", "normal", "hard"] as const).map((x) => ({ value: x, label: levels[x] }))} /></Group>
          <Field label={L("Session length", "Duración de sesión")}><NumberInput value={d.sessionLength} min={1} max={300} onChange={(sessionLength) => setDefault({ sessionLength })} /></Field>
        </div>
        <div className="mt-3 divide-y divide-line">
          <Toggle label={L("Timer", "Cronómetro")} checked={d.timer} onChange={(timer) => setDefault({ timer })} />
          <Toggle label={L("Sound effects", "Sonidos")} checked={d.sound} onChange={(sound) => setDefault({ sound })} />
          <Toggle label={L("Next question automatically", "Pasar solo a la siguiente")} checked={d.autoAdvance} onChange={(autoAdvance) => setDefault({ autoAdvance })} />
        </div>
      </Panel>
      {viewer.kind === "account" && (
        <Panel title={L("Access", "Acceso")}>
          <Toggle label={L("Approve new accounts by hand", "Aprobar las cuentas nuevas a mano")} hint={L("Recommended: anyone with an active account can see your ACAAN rules.", "Recomendado: cualquier cuenta activa puede ver tus reglas del ACAAN.")} checked={g.requireApproval} onChange={(requireApproval) => setG({ ...g, requireApproval })} />
        </Panel>
      )}
      <div className="flex flex-wrap items-center gap-4">
        <Button variant="primary" disabled={busy || !dirty} onClick={() => run(() => saveConfig("global", g))}>{L("Save", "Guardar")}</Button>
        {result && <span role="status" className={result.ok ? "text-good" : "text-bad"}>{result.text}</span>}
      </div>
    </div>
  );
}
