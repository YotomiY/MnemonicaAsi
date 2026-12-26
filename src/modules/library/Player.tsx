"use client";
import { X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { Button, Progress } from "@/components/ui";
import { useL } from "@/hooks/useLang";

export interface Frame { caption: string; body: React.ReactNode; plan?: string }
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

/** Full screen, one thing at a time, large enough to read with cards in your hands. */
export function Player({ title, frames, timed, onClose }: { title: string; frames: Frame[]; timed?: boolean; onClose(): void }) {
  const L = useL();
  const [at, setAt] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const [running, setRunning] = useState(false);
  const box = useRef<HTMLDialogElement>(null), stage = useRef<HTMLDivElement>(null);
  useEffect(() => { const d = box.current!; d.showModal(); return () => d.close(); }, []);
  useEffect(() => { stage.current?.scrollTo(0, 0); }, [at]);
  useEffect(() => {
    if (!running) return;
    // Measured against the clock, because timers slow down in the background.
    const from = Date.now() - seconds * 1000, t = setInterval(() => setSeconds(Math.floor((Date.now() - from) / 1000)), 250);
    return () => clearInterval(t);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- continues from the time shown when it starts
  }, [running]);
  const f = frames[at], last = at === frames.length - 1;
  const go = (by: number) => setAt((n) => Math.min(frames.length - 1, Math.max(0, n + by)));
  return (
    <dialog ref={box} onCancel={(e) => { e.preventDefault(); onClose(); }} aria-label={title}
      onKeyDown={(e) => { if (e.key === "ArrowRight") go(1); if (e.key === "ArrowLeft") go(-1); }}
      className="m-0 h-dvh max-h-none w-screen max-w-none bg-bg text-ink open:flex open:flex-col">
      <div className="flex items-center gap-4 px-5 py-3">
        <span className="min-w-0 flex-1 truncate font-semibold">{title}</span>
        {timed && <><span className="tnum text-xl font-semibold" role="timer">{clock(seconds)}</span><Button size="sm" onClick={() => setRunning(!running)}>{running ? L("Pause", "Pausa") : seconds ? L("Continue", "Seguir") : L("Start", "Empezar")}</Button></>}
        <Button size="sm" variant="ghost" aria-label={L("Close", "Cerrar")} onClick={onClose}><X size={22} /></Button>
      </div>
      <Progress value={(at + 1) / frames.length} label={L("Progress", "Progreso")} />
      <div ref={stage} className="flex-1 overflow-y-auto px-5 py-8">
        <div key={at} className="mx-auto max-w-2xl animate-deal">
          <p className="mb-4 font-medium text-muted">{f.caption}</p>
          <div className="text-2xl leading-snug [&_li]:list-none [&_ul]:pl-0 sm:text-3xl">{f.body}</div>
        </div>
      </div>
      <div className="mx-auto flex w-full max-w-2xl items-center gap-3 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-3">
        <Button size="lg" disabled={!at} onClick={() => go(-1)}>{L("Back", "Atrás")}</Button>
        <span className="flex-1 text-center text-sm text-muted">{f.plan}</span>
        <Button size="lg" variant="primary" autoFocus onClick={() => (last ? onClose() : go(1))}>{last ? L("Finish", "Terminar") : L("Next", "Siguiente")}</Button>
      </div>
    </dialog>
  );
}
