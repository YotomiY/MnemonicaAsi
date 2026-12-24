"use client";
import Link from "next/link";
import { useMemo } from "react";
import { cx, PageHeader, Panel, pct, Stat } from "@/components/ui";
import { MODULES, type ModuleId } from "@/data/settings";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { formatDuration, formatMs } from "@/utils/time";
import { PositionGrid, TrendChart } from "./Charts";
import { byDay, itemStats, mostMissed, sliceModule, slowest, streak, summarize, type ItemStat } from "./compute";
import { itemLabel, MODULE_LABEL } from "./labels";
import { ExportButtons } from "./ExportButtons";
import type { TrainingSession } from "@/modules/training/types";

export function StatTabs({ active }: { active: ModuleId | "all" }) {
  const L = useL();
  const tabs = [{ href: "/stats", id: "all", label: L("All", "Todo") }, ...MODULES.map((m) => ({ href: `/stats/${m}`, id: m, label: L(MODULE_LABEL[m]) }))];
  return (
    <nav aria-label={L("Statistics by module", "Estadísticas por módulo")} className="mb-5 flex gap-1 overflow-x-auto">
      {tabs.map((t) => (
        <Link key={t.id} href={t.href} aria-current={t.id === active ? "page" : undefined}
          className={cx("rounded-xl px-4 py-2 font-medium", t.id === active ? "bg-accent text-accent-ink" : "text-muted hover:text-ink")}>{t.label}</Link>
      ))}
    </nav>
  );
}

function ItemList({ title, items, value, label, empty }: { title: string; items: ItemStat[]; value(i: ItemStat): string; label(key: string): string; empty: string }) {
  return (
    <Panel title={title}>
      {items.length ? (
        <ol className="tnum divide-y divide-line">
          {items.map((i) => (
            <li key={i.key} className="flex justify-between gap-4 py-2">
              <span className="font-semibold">{label(i.key)}</span><span className="text-muted">{value(i)}</span>
            </li>
          ))}
        </ol>
      ) : <p className="text-muted">{empty}</p>}
    </Panel>
  );
}

/** Statistics body. The admin panel reuses it to look at another user's sessions. */
export function StatsView({ sessions: all, module }: { sessions: TrainingSession[]; module?: ModuleId }) {
  const L = useL();
  const { config } = useApp();
  const sessions = useMemo(() => sliceModule(all, module), [all, module]);
  const sum = useMemo(() => summarize(sessions), [sessions]);
  const days = useMemo(() => byDay(sessions).slice(-60), [sessions]);
  const attempts = useMemo(() => sessions.flatMap((s) => s.attempts), [sessions]);
  const byCard = useMemo(() => itemStats(attempts, (a) => a.card), [attempts]);
  const byPos = useMemo(() => itemStats(attempts.filter((a) => a.module !== "butterfly"), (a) => a.pos?.toString()), [attempts]);
  const card = (k: string) => itemLabel(k, config);
  const missedText = (i: ItemStat) => L(`${i.missed} missed of ${i.seen}`, `${i.missed} fallos de ${i.seen}`);
  const none = L("Nothing yet.", "Nada todavía.");

  if (!sum.exercises)
    return <Panel><p className="py-8 text-center text-muted">{L("No training recorded yet. Finish a session and it will show up here.", "Aún no hay entrenamientos. Termina una sesión y aparecerá aquí.")}</p></Panel>;
  return (
    <div className="space-y-5">
      <Panel>
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
          <Stat label={L("Exercises", "Ejercicios")} value={sum.exercises.toLocaleString()} note={`${sum.correct} ${L("correct", "aciertos")} · ${sum.incorrect} ${L("wrong", "fallos")}`} />
          <Stat label={L("Accuracy", "Precisión")} value={pct(sum.accuracy)} />
          <Stat label={L("Average time", "Tiempo medio")} value={formatMs(sum.avgMs)} />
          <Stat label={L("Training time", "Tiempo entrenado")} value={formatDuration(sum.timeMs)} note={sum.sessions === 1 ? L("1 session", "1 sesión") : L(`${sum.sessions} sessions`, `${sum.sessions} sesiones`)} />
          <Stat label={L("Fastest correct", "Acierto más rápido")} value={formatMs(sum.fastestMs)} />
          <Stat label={L("Best session accuracy", "Mejor precisión en sesión")} value={pct(sum.bestAccuracy)} note={L("10+ questions", "10+ preguntas")} />
          <Stat label={L("Best session average", "Mejor media en sesión")} value={formatMs(sum.bestAvgMs)} note={L("80%+ correct", "80 %+ aciertos")} />
          <Stat label={L("Streak", "Racha")} value={streak(sessions) === 1 ? L("1 day", "1 día") : L(`${streak(sessions)} days`, `${streak(sessions)} días`)} />
        </div>
      </Panel>
      <div className="grid gap-5 lg:grid-cols-2">
        <Panel title={L("Accuracy by day", "Precisión por día")}>
          <TrendChart data={days} pick="accuracy" name={L("Accuracy", "Precisión")} format={(v) => `${Math.round(v * 100)}%`} domain={[0, 1]} color="var(--chart-1)" />
        </Panel>
        <Panel title={L("Average response time by day", "Tiempo medio de respuesta por día")}>
          <TrendChart data={days} pick="avgMs" name={L("Time", "Tiempo")} format={(v) => `${(v / 1000).toFixed(1)}s`} color="var(--chart-2)" />
        </Panel>
      </div>
      {module !== "butterfly" && byPos.length > 0 && (
        <Panel title={L("Accuracy by stack position", "Precisión por posición")}><PositionGrid stats={byPos} /></Panel>
      )}
      <div className="grid gap-5 md:grid-cols-2">
        <ItemList title={L("Most missed cards", "Cartas más falladas")} items={mostMissed(byCard)} label={card} value={missedText} empty={none} />
        <ItemList title={L("Slowest cards", "Cartas más lentas")} items={slowest(byCard)} label={card} value={(i) => formatMs(i.avgMs)} empty={none} />
        {module !== "butterfly" && (
          <ItemList title={L("Hardest positions", "Posiciones más difíciles")} items={mostMissed(byPos)} label={(k) => `${k} · ${card(config.mnemonica[Number(k) - 1])}`} value={missedText} empty={none} />
        )}
      </div>
    </div>
  );
}

export function StatsPage({ module }: { module?: ModuleId }) {
  const L = useL();
  const { sessions } = useApp();
  return (
    <>
      <PageHeader title={L("Statistics", "Estadísticas")} action={<ExportButtons />} />
      <StatTabs active={module ?? "all"} />
      <StatsView sessions={sessions} module={module} />
    </>
  );
}
