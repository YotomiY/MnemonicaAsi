"use client";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useState } from "react";
import { cx } from "@/components/ui";
import { cardLabel } from "@/data/cards";
import { useApp } from "@/hooks/useApp";
import { useL, useLang } from "@/hooks/useLang";
import type { DayPoint, ItemStat } from "./compute";

/** One measure per day. Every chart has a table with the same numbers. */
export function TrendChart({ data, pick, format, color, domain, name }: {
  data: DayPoint[]; pick: "accuracy" | "avgMs"; format(v: number): string; color: string; domain?: [number, number]; name: string;
}) {
  const L = useL();
  const lang = useLang();
  const date = (d: string) => new Date(`${d}T12:00`).toLocaleDateString(lang, { day: "numeric", month: "short" });
  if (data.length < 2)
    return <p className="py-10 text-center text-muted">{L("Train on two different days to see a trend.", "Entrena en dos días distintos para ver la evolución.")}</p>;
  return (
    <>
      <div className="h-56">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 10, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} stroke="var(--line)" />
            <XAxis dataKey="day" tickFormatter={date} tick={{ fill: "var(--muted)", fontSize: 12 }} tickLine={false} axisLine={{ stroke: "var(--line)" }} minTickGap={28} />
            <YAxis domain={domain ?? [0, "auto"]} tickFormatter={format} tick={{ fill: "var(--muted)", fontSize: 12 }} tickLine={false} axisLine={false} width={48} />
            <Tooltip cursor={{ stroke: "var(--muted)", strokeWidth: 1 }}
              content={({ active, payload }) => {
                const p = active && (payload?.[0]?.payload as DayPoint | undefined);
                return p ? (
                  <div className="tnum rounded-xl border border-line bg-raised px-3 py-2 text-sm">
                    <div className="text-muted">{date(p.day)}</div>
                    <div className="font-semibold">{format(p[pick])}</div>
                    <div className="text-muted">{p.exercises} {L("exercises", "ejercicios")}</div>
                  </div>
                ) : null;
              }} />
            <Line type="linear" dataKey={pick} stroke={color} strokeWidth={2} strokeLinecap="round" isAnimationActive={false}
              dot={data.length <= 31 ? { r: 4, fill: color, stroke: "var(--surface)", strokeWidth: 2 } : false}
              activeDot={{ r: 5, fill: color, stroke: "var(--surface)", strokeWidth: 2 }} />
          </LineChart>
        </ResponsiveContainer>
      </div>
      <details className="mt-3 text-sm">
        <summary className="text-muted">{L("Show as table", "Ver como tabla")}</summary>
        <table className="tnum mt-2 w-full text-left">
          <thead className="text-muted"><tr><th className="py-1 font-medium">{L("Day", "Día")}</th><th className="font-medium">{name}</th><th className="font-medium">{L("Exercises", "Ejercicios")}</th></tr></thead>
          <tbody>{[...data].reverse().map((d) => <tr key={d.day} className="border-t border-line"><td className="py-1">{date(d.day)}</td><td>{format(d[pick])}</td><td>{d.exercises}</td></tr>)}</tbody>
        </table>
      </details>
    </>
  );
}

/** Accuracy for each of the 52 positions. More filled = more accurate. */
export function PositionGrid({ stats }: { stats: ItemStat[] }) {
  const L = useL();
  const { config } = useApp();
  const [active, setActive] = useState<number | null>(null);
  const by = new Map(stats.map((s) => [Number(s.key), s]));
  const s = active ? by.get(active) : undefined;
  return (
    <>
      <div className="grid grid-cols-[repeat(13,minmax(0,1fr))] gap-0.5 sm:gap-1" onMouseLeave={() => setActive(null)}>
        {config.mnemonica.map((card, i) => {
          const pos = i + 1;
          const stat = by.get(pos);
          const acc = stat ? 1 - stat.errorRate : null;
          return (
            <button key={pos} type="button" onMouseEnter={() => setActive(pos)} onFocus={() => setActive(pos)} onClick={() => setActive(pos)}
              aria-label={`${pos}, ${cardLabel(card)}: ${acc === null ? L("not practised", "sin practicar") : `${Math.round(acc * 100)}%`}`}
              style={acc === null ? undefined : { background: `color-mix(in oklab, var(--chart-1) ${Math.round(12 + acc * 88)}%, var(--surface))` }}
              className={cx("tnum aspect-square rounded-md text-[10px] font-medium sm:text-sm",
                acc === null ? "border border-line text-muted" : acc > 0.55 ? "text-white" : "text-ink", active === pos && "outline-2 outline-ink")}>
              {pos}
            </button>
          );
        })}
      </div>
      <div className="tnum mt-3 flex min-h-6 flex-wrap items-center justify-between gap-3 text-sm">
        <span role="status">
          {active ? (
            <><b>{active} · {cardLabel(config.mnemonica[active - 1])}</b>{" "}
              <span className="text-muted">{s ? `${Math.round((1 - s.errorRate) * 100)}% · ${s.seen} ${L("answers", "respuestas")} · ${(s.avgMs / 1000).toFixed(2)}s` : L("not practised yet", "sin practicar")}</span></>
          ) : <span className="text-muted">{L("Point at a position for details.", "Señala una posición para ver el detalle.")}</span>}
        </span>
        <span className="flex items-center gap-2 text-muted">0%
          <span aria-hidden className="h-2.5 w-24 rounded-full" style={{ background: "linear-gradient(90deg, color-mix(in oklab, var(--chart-1) 12%, var(--surface)), var(--chart-1))" }} />100%
        </span>
      </div>
    </>
  );
}
