"use client";
import { useState } from "react";
import { Notice } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { resolveOptions } from "@/data/settings";
import { createRun, groupMistakes, type Run, type RunRequest } from "./run";
import { Runner } from "./Runner";
import { SessionReport } from "./SessionReport";
import type { TrainingSession } from "./types";

/**
 * Wraps a setup screen with the whole flow: setup → training → report.
 * `children` receives a function that starts a session from a request.
 */
export function TrainingHost({ children }: { children: (start: (make: () => RunRequest) => void) => React.ReactNode }) {
  const L = useL();
  const { config, settings, acaan, addSession } = useApp();
  const [run, setRun] = useState<Run | null>(null);
  const [report, setReport] = useState<TrainingSession | null>(null);
  const [empty, setEmpty] = useState(false);
  /** Rebuilds the last session, so "train again" draws new questions. */
  const [again, setAgain] = useState<(() => RunRequest) | null>(null);

  const launch = (req: RunRequest) => {
    const r = createRun(req, config, settings, acaan);
    setEmpty(!r.queue.length);
    setReport(null);
    setRun(r.queue.length ? r : null);
    window.scrollTo(0, 0);
  };
  const start = (make: () => RunRequest) => {
    setAgain(() => make);
    launch(make());
  };

  if (run)
    return (
      <Runner key={run.key} run={run} onCancel={() => setRun(null)}
        onFinish={(s) => {
          addSession(s);
          setRun(null);
          setReport(s);
          window.scrollTo(0, 0);
        }} />
    );
  if (report)
    return (
      <SessionReport session={report} onClose={() => setReport(null)}
        onAgain={() => (again ? launch(again()) : setReport(null))}
        onReview={() => {
          const m = report.module === "custom" ? null : settings[report.module];
          launch({
            title: ["Mistake review", "Repaso de errores"], module: report.module, mode: "review",
            specs: groupMistakes(report.attempts.filter((a) => !a.ok)),
            options: resolveOptions(settings, m ?? settings.mnemonica),
          });
        }} />
    );
  return (
    <>
      {empty && (
        <div className="mb-5">
          <Notice tone="warn">{L("There is nothing to train with these options. Check the selected cards, positions or stages.", "No hay nada que entrenar con estas opciones. Revisa las cartas, posiciones o fases elegidas.")}</Notice>
        </div>
      )}
      {children(start)}
    </>
  );
}
