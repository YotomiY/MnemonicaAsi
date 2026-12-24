"use client";
import { ChevronDown } from "lucide-react";
import { useState } from "react";
import { Button, Choices, PageHeader, Panel, pct } from "@/components/ui";
import { MODULES, type ModuleId } from "@/data/settings";
import { useApp } from "@/hooks/useApp";
import { useL, useLang } from "@/hooks/useLang";
import { AttemptTable } from "@/modules/training/SessionReport";
import type { TrainingSession } from "@/modules/training/types";
import { formatMs } from "@/utils/time";
import { ExportButtons } from "./ExportButtons";
import { MODE_LABEL, MODULE_LABEL } from "./labels";

export function SessionList({ sessions }: { sessions: TrainingSession[] }) {
  const L = useL();
  const lang = useLang();
  const [limit, setLimit] = useState(30);
  const [open, setOpen] = useState<string | null>(null);
  const list = [...sessions].reverse();
  if (!list.length) return <p className="py-8 text-center text-muted">{L("No sessions yet.", "Aún no hay sesiones.")}</p>;
  return (
    <>
      <ul className="divide-y divide-line">
        {list.slice(0, limit).map((s) => {
          const missed = s.attempts.filter((a) => !a.ok);
          return (
            <li key={s.id}>
              <button type="button" aria-expanded={open === s.id} onClick={() => setOpen(open === s.id ? null : s.id)}
                className="tnum grid w-full grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 py-3.5 text-left sm:grid-cols-[1.4fr_1fr_auto_auto_auto]">
                <span><b>{L(MODULE_LABEL[s.module])}</b> <span className="text-muted">{L(MODE_LABEL[s.mode] ?? [s.mode, s.mode])}</span></span>
                <span className="order-3 text-sm text-muted sm:order-none">{new Date(s.startedAt).toLocaleString(lang, { dateStyle: "medium", timeStyle: "short" })}</span>
                <span className="order-4 text-right text-sm text-muted sm:order-none">{s.correct}/{s.total} · {pct(s.correct / s.total)} · {formatMs(s.avgMs)}</span>
                <span className="text-right"><b className="text-lg">{s.score}</b> <span className="text-sm text-muted">{L("points", "puntos")}</span></span>
                <ChevronDown size={18} aria-hidden className={`hidden text-muted transition sm:block ${open === s.id ? "rotate-180" : ""}`} />
              </button>
              {open === s.id && (
                <div className="pb-5">
                  {missed.length ? <><h3 className="mb-1 font-semibold">{L("Mistakes", "Fallos")}</h3><AttemptTable attempts={missed} /></>
                    : <p className="text-muted">{L("No mistakes in this session.", "Sin fallos en esta sesión.")}</p>}
                </div>
              )}
            </li>
          );
        })}
      </ul>
      {list.length > limit && <Button className="mt-4 w-full" onClick={() => setLimit(limit + 30)}>{L("Show more", "Ver más")}</Button>}
    </>
  );
}

export function HistoryPage() {
  const L = useL();
  const { sessions } = useApp();
  const [filter, setFilter] = useState<ModuleId | "custom" | "all">("all");
  return (
    <>
      <PageHeader title={L("Training history", "Historial")} action={<ExportButtons />} />
      <div className="mb-4">
        <Choices value={filter} onChange={(v) => setFilter(v)}
          options={[{ value: "all", label: L("All", "Todo") }, ...([...MODULES, "custom"] as const).map((m) => ({ value: m, label: L(MODULE_LABEL[m]) }))]} />
      </div>
      <Panel><SessionList key={filter} sessions={filter === "all" ? sessions : sessions.filter((s) => s.module === filter)} /></Panel>
    </>
  );
}
