"use client";
import { Trophy } from "lucide-react";
import { Button, Panel, pct, Stat } from "@/components/ui";
import { pickText } from "@/data/acaan";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { RECORD_MIN, summarize } from "@/modules/statistics/compute";
import { MODE_LABEL, MODULE_LABEL, specLabel } from "@/modules/statistics/labels";
import { formatMs } from "@/utils/time";
import { answerLabel } from "./questions";
import type { Attempt, TrainingSession } from "./types";

/** Table of answers, shared by the report and the history page. */
export function AttemptTable({ attempts }: { attempts: Attempt[] }) {
  const L = useL();
  const { config, settings } = useApp();
  const options = [...config.acaan.handlingOptions.map((o) => ({ ...o, label: pickText(o.label, settings.lang) })), ...config.butterfly.filter((c) => c.special)];
  return (
    <div className="overflow-x-auto">
      <table className="tnum w-full text-left text-sm">
        <thead className="text-muted">
          <tr>{[L("Exercise", "Ejercicio"), L("Question", "Pregunta"), L("Your answer", "Tu respuesta"), L("Solution", "Solución"), L("Time", "Tiempo")].map((h) => <th key={h} className="py-2 pr-4 font-medium">{h}</th>)}</tr>
        </thead>
        <tbody>
          {attempts.map((a, i) => {
            const d = specLabel(a, config);
            return (
              <tr key={i} className="border-t border-line">
                <td className="py-2 pr-4 text-muted">{L(d.type)}</td>
                <td className="py-2 pr-4 font-semibold">{d.item}</td>
                <td className="py-2 pr-4">{a.given === null ? L("Out of time", "Sin tiempo") : a.given === "missed" ? L("Not known", "No la sabía") : a.given === "known" ? L("Known", "La sabía") : answerLabel(a.given, options)}</td>
                <td className="py-2 pr-4 font-semibold">{answerLabel(a.expected, options)}</td>
                <td className="py-2">{formatMs(a.ms)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function SessionReport({ session: s, onAgain, onReview, onClose }: {
  session: TrainingSession; onAgain(): void; onReview(): void; onClose(): void;
}) {
  const L = useL();
  const { sessions } = useApp();
  const before = summarize(sessions.filter((x) => x.id !== s.id && x.module === s.module && x.mode === s.mode));
  const now = summarize([s]);
  const records = s.total >= RECORD_MIN && before.sessions > 0
    ? [
        now.bestAccuracy !== null && (before.bestAccuracy === null || now.bestAccuracy > before.bestAccuracy) && L("Best accuracy", "Mejor precisión"),
        now.bestAvgMs !== null && (before.bestAvgMs === null || now.bestAvgMs < before.bestAvgMs) && L("Best average time", "Mejor tiempo medio"),
      ].filter(Boolean)
    : [];
  const missed = s.attempts.filter((a) => !a.ok);
  const slow = [...s.attempts].sort((a, b) => b.ms - a.ms).slice(0, 5);

  return (
    <div className="mx-auto max-w-3xl animate-deal space-y-5">
      <header>
        <p className="text-muted">{L(MODULE_LABEL[s.module])} · {L(MODE_LABEL[s.mode] ?? [s.mode, s.mode])}</p>
        <h1 className="text-3xl sm:text-4xl">{L("Session report", "Informe de la sesión")}</h1>
      </header>
      {records.length > 0 && (
        <p className="flex items-center gap-2 font-semibold"><Trophy size={20} className="text-warn" aria-hidden /> {L("New personal record", "Nuevo récord personal")}: {records.join(", ")}</p>
      )}
      <Panel>
        <div className="grid grid-cols-2 gap-x-4 gap-y-6 sm:grid-cols-4">
          <Stat label={L("Score", "Puntuación")} value={s.score} note={L("out of 100", "de 100")} />
          <Stat label={L("Accuracy", "Precisión")} value={pct(s.correct / s.total)} note={before.accuracy !== null ? `${L("usual", "habitual")} ${pct(before.accuracy)}` : undefined} />
          <Stat label={L("Average time", "Tiempo medio")} value={formatMs(s.avgMs)} note={before.avgMs !== null ? `${L("usual", "habitual")} ${formatMs(before.avgMs)}` : undefined} />
          <Stat label={L("Fastest correct", "Acierto más rápido")} value={formatMs(now.fastestMs)} />
          <Stat label={L("Correct", "Aciertos")} value={s.correct} />
          <Stat label={L("Wrong", "Fallos")} value={s.total - s.correct} />
          <Stat label={L("Total time", "Tiempo total")} value={formatMs(s.durationMs)} />
        </div>
      </Panel>
      <div className="flex flex-wrap gap-3">
        <Button variant="primary" onClick={onAgain}>{L("Train again", "Entrenar otra vez")}</Button>
        {missed.length > 0 && <Button onClick={onReview}>{missed.length === 1 ? L("Repeat the mistake", "Repetir el fallo") : L(`Repeat ${missed.length} mistakes`, `Repetir ${missed.length} fallos`)}</Button>}
        <Button variant="ghost" onClick={onClose}>{L("Done", "Listo")}</Button>
      </div>
      {missed.length > 0 && <Panel title={L("Mistakes", "Fallos")}><AttemptTable attempts={missed} /></Panel>}
      <Panel title={L("Slowest answers", "Respuestas más lentas")}><AttemptTable attempts={slow} /></Panel>
    </div>
  );
}
