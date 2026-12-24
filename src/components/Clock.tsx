"use client";
import { useEffect, useState } from "react";
import { useL } from "@/hooks/useLang";
import { cx } from "./ui";

/**
 * Shows elapsed time, or time left when there is a limit. Display only: answers
 * are measured separately with performance.now(), never by counting ticks.
 */
export function Clock({ elapsed, limit, running }: { elapsed(): number; limit: number | null; running: boolean }) {
  const L = useL();
  const [ms, setMs] = useState(0);
  useEffect(() => {
    if (!running) return;
    let id = 0;
    const tick = () => {
      setMs(elapsed());
      id = requestAnimationFrame(tick);
    };
    tick();
    return () => cancelAnimationFrame(id);
  }, [running, elapsed]);
  const shown = limit === null ? ms : Math.max(0, limit - ms);
  const low = limit !== null && shown < Math.min(3000, limit / 3);
  return (
    <span role="timer" aria-label={limit === null ? L("Elapsed time", "Tiempo transcurrido") : L("Time left", "Tiempo restante")}
      className={cx("tnum text-lg font-semibold", low && "text-bad")}>
      {(shown / 1000).toFixed(1)}s
    </span>
  );
}
