"use client";
import Link from "next/link";
import { useMemo } from "react";
import { Button, Notice, Panel, pct, Progress, Stat } from "@/components/ui";
import { MODULES, resolveOptions, type ModuleId } from "@/data/settings";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { groupMistakes } from "@/modules/training/run";
import { TrainingHost } from "@/modules/training/TrainingHost";
import { dayKey, formatDuration, formatMs } from "@/utils/time";
import { recommend, sliceModule, streak, summarize } from "./compute";
import { MODULE_LABEL, specLabel } from "./labels";
import { PlayingCard } from "@/components/PlayingCard";

function ModuleCard({ id }: { id: ModuleId }) {
  const L = useL();
  const { sessions, settings } = useApp();
  const mine = useMemo(() => sliceModule(sessions, id), [sessions, id]);
  const s = useMemo(() => summarize(mine), [mine]);
  const today = mine.filter((x) => dayKey(x.startedAt) === dayKey(new Date())).reduce((n, x) => n + x.total, 0);
  const goal = settings.goals[id];
  const about: Record<ModuleId, string> = {
    butterfly: L("Read the marks on the backs, faster and without doubt.", "Lee las marcas del dorso, más rápido y sin dudar."),
    mnemonica: L("Every card and its number, in both directions.", "Cada carta y su número, en las dos direcciones."),
    acaan: L("Position, break and handling, against the clock.", "Posición, break y manejo, contrarreloj."),
  };
  return (
    <Panel className="flex flex-col">
      <h2 className="text-xl">{L(MODULE_LABEL[id])}</h2>
      <p className="mb-5 mt-1 text-muted">{about[id]}</p>
      <div className="mb-5 grid grid-cols-2 gap-4">
        <Stat label={L("Exercises", "Ejercicios")} value={s.exercises.toLocaleString()} />
        <Stat label={L("Accuracy", "Precisión")} value={pct(s.accuracy)} />
        <Stat label={L("Average time", "Tiempo medio")} value={formatMs(s.avgMs)} />
        <Stat label={L("Best", "Récord")} value={formatMs(s.fastestMs)} note={s.bestAccuracy !== null ? `${pct(s.bestAccuracy)} ${L("in a session", "en una sesión")}` : undefined} />
      </div>
      {goal > 0 && (
        <div className="mb-5">
          <div className="tnum mb-1.5 flex justify-between text-sm"><span className="text-muted">{L("Today's goal", "Objetivo de hoy")}</span><span>{today} / {goal}</span></div>
          <Progress value={today / goal} label={L("Today's goal", "Objetivo de hoy")} />
        </div>
      )}
      <Link href={`/${id}`} className="mt-auto rounded-xl bg-accent px-4 py-3 text-center font-semibold text-accent-ink hover:opacity-90">{L("Start training", "Entrenar")}</Link>
    </Panel>
  );
}

export function DashboardPage() {
  const L = useL();
  const { viewer, sessions, config, settings, displayName } = useApp();
  const all = useMemo(() => summarize(sessions), [sessions]);
  const recs = useMemo(() => recommend(sessions), [sessions]);
  return (
    <TrainingHost>
      {(start) => (
        <div className="space-y-5">
          <header className="flex items-end justify-between gap-6 pb-2">
            <div>
              <h1 className="text-3xl sm:text-4xl">{displayName ? L(`Hello, ${displayName}`, `Hola, ${displayName}`) : L("Ready to practise?", "¿Listo para practicar?")}</h1>
              <p className="tnum mt-2 text-muted">
                {streak(sessions) > 0 ? L(`${streak(sessions)}-day training streak.`, `Racha de entrenamiento: ${streak(sessions)} ${streak(sessions) === 1 ? "día" : "días"}.`) : L("Train today to start a streak.", "Entrena hoy para empezar una racha.")}
              </p>
            </div>
            <div aria-hidden className="hidden pr-6 text-4xl sm:flex">
              {config.mnemonica.slice(0, 4).map((c, i) => (
                <span key={c} className="-ml-9 first:ml-0" style={{ transform: `rotate(${(i - 1.5) * 9}deg) translateY(${Math.abs(i - 1.5) * 5}px)` }}><PlayingCard code={c} /></span>
              ))}
            </div>
          </header>

          {viewer.kind === "demo" && <Notice>{L("You are in the demo. Your progress is kept only in this browser.", "Estás en la demo. Tu progreso se guarda solo en este navegador.")}</Notice>}
          {viewer.kind === "local" && <Notice>{L("Local mode: no accounts, and everything is saved only in this browser. Connect Supabase (see the README) to add logins and sync.", "Modo local: sin cuentas y todo se guarda solo en este navegador. Conecta Supabase (ver el README) para tener inicio de sesión y sincronización.")}</Notice>}

          <div className="grid gap-5 lg:grid-cols-3">
            {MODULES.filter((m) => config.global.modules[m]).map((m) => <ModuleCard key={m} id={m} />)}
          </div>

          <Panel title={L("Overall progress", "Progreso general")} action={<Link href="/stats" className="text-sm font-semibold underline">{L("All statistics", "Todas las estadísticas")}</Link>}>
            <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
              <Stat label={L("Training time", "Tiempo entrenado")} value={formatDuration(all.timeMs)} />
              <Stat label={L("Exercises", "Ejercicios")} value={all.exercises.toLocaleString()} />
              <Stat label={L("Accuracy", "Precisión")} value={pct(all.accuracy)} />
              <Stat label={L("Average time", "Tiempo medio")} value={formatMs(all.avgMs)} />
            </div>
          </Panel>

          {recs.length > 0 && (
            <Panel title={L("Practise next", "Qué practicar ahora")}
              action={<Button size="sm" variant="primary" onClick={() => start(() => ({
                title: ["Recommended", "Recomendado"], module: "custom", mode: "custom",
                specs: groupMistakes(recs.map((r) => r.spec)), options: resolveOptions(settings, { ...settings.mnemonica, count: null }),
              }))}>{L("Train these", "Entrenar estas")}</Button>}>
              <ul className="tnum grid gap-x-8 sm:grid-cols-2">
                {recs.map((r) => {
                  const d = specLabel(r.spec, config);
                  return (
                    <li key={r.key} className="flex justify-between gap-3 border-b border-line py-2">
                      <span><b>{d.item}</b> <span className="text-sm text-muted">{L(d.type)}</span></span>
                      <span className="text-sm text-muted">{pct(1 - r.errorRate)} · {formatMs(r.avgMs)}</span>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          )}
        </div>
      )}
    </TrainingHost>
  );
}
