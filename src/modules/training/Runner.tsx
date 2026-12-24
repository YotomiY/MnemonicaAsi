"use client";
import { Check, Expand, Shrink, X } from "lucide-react";
import { useCallback, useEffect, useEffectEvent, useRef, useState } from "react";
import { CardInput, ChoiceInput, NumberPad } from "@/components/AnswerInputs";
import { Clock } from "@/components/Clock";
import { QuestionDisplay } from "@/components/QuestionDisplay";
import { Button, cx, pct, Progress } from "@/components/ui";
import { pickText } from "@/data/acaan";
import { cardLabel } from "@/data/cards";
import { useApp } from "@/hooks/useApp";
import { useKeys } from "@/hooks/useKeys";
import { useL } from "@/hooks/useLang";
import { formatMs } from "@/utils/time";
import { playSound } from "@/utils/sound";
import { advance, answer, currentQuestion, startRun, timeLimit, type RunState } from "./engine";
import { answerLabel, KIND_LABEL, normalizeAnswer } from "./questions";
import type { Run } from "./run";
import { mean, sessionScore } from "./scoring";
import type { Attempt, Question, TrainingSession } from "./types";

/** Plays a session: shows questions, measures time, gives feedback, returns the result. */
export function Runner({ run, onFinish, onCancel }: { run: Run; onFinish(s: TrainingSession): void; onCancel(): void }) {
  const L = useL();
  const { settings } = useApp();
  const { options, rules } = run;
  const [state, setState] = useState<RunState>(() => startRun(run.queue));
  const [revealedMs, setRevealedMs] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [focus, setFocus] = useState(false);
  const [startedAt] = useState(() => new Date().toISOString());
  const root = useRef<HTMLDivElement>(null);

  const done = state.phase === "done";
  const q = done ? null : currentQuestion(state);
  const step = `${state.e}-${state.q}`;
  const limit = done ? null : timeLimit(state, rules);
  const asking = state.phase === "question" && revealedMs === null;

  // Elapsed time of the current question. Without a limit, time in a hidden tab is not counted.
  const clock = useRef({ start: 0, hiddenAt: 0 });
  const elapsed = useCallback(() => performance.now() - clock.current.start, []);
  useEffect(() => {
    clock.current = { start: performance.now(), hiddenAt: 0 };
  }, [step]);
  useEffect(() => {
    if (limit !== null) return;
    const onVisibility = () => {
      const c = clock.current;
      if (document.hidden) c.hiddenAt = performance.now();
      else if (c.hiddenAt) {
        c.start += performance.now() - c.hiddenAt;
        c.hiddenAt = 0;
      }
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => document.removeEventListener("visibilitychange", onVisibility);
  }, [limit]);

  const record = (given: string | null, ms: number) => {
    const next = answer(state, rules, given, ms);
    if (next === state) return;
    if (options.sound && next.phase !== "question") playSound(next.current.every((a) => a.ok) || next.attempts.at(-1)!.ok ? "good" : "bad");
    setRevealedMs(null);
    setError(null);
    setState(next);
  };
  const submit = (raw: string) => {
    if (!q || state.phase !== "question") return;
    const ms = revealedMs ?? elapsed();
    const valid = normalizeAnswer(q.input, raw);
    if (valid === null) {
      setError(q.input.type === "number"
        ? L(`Enter a number from ${q.input.min} to ${q.input.max}.`, `Escribe un número del ${q.input.min} al ${q.input.max}.`)
        : L("That is not a valid answer.", "Esa respuesta no es válida."));
      return;
    }
    record(valid, ms);
  };
  const next = () => setState((s) => advance(s, rules));

  const onTimeout = useEffectEvent(() => record(null, limit ?? elapsed()));
  useEffect(() => {
    if (!asking || limit === null) return;
    const t = setTimeout(() => onTimeout(), limit);
    return () => clearTimeout(t);
  }, [step, asking, limit]);

  // Automatic progression leaves mistakes on screen for longer.
  const resting = state.phase === "feedback" || state.phase === "exercise";
  const allOk = state.current.every((a) => a.ok);
  useEffect(() => {
    if (!options.autoAdvance || !resting) return;
    const wait = state.phase === "exercise" ? (allOk ? 2000 : 4500) : allOk ? 700 : 2500;
    const t = setTimeout(() => setState((s) => advance(s, rules)), wait);
    return () => clearTimeout(t);
  }, [options.autoAdvance, resting, state.phase, allOk, rules, step]);

  const finish = useEffectEvent(() => {
    const a = state.attempts;
    if (document.fullscreenElement) void document.exitFullscreen();
    if (!a.length) return onCancel();
    if (options.sound) playSound("done");
    onFinish({
      id: crypto.randomUUID(), module: run.module, mode: run.mode, startedAt,
      durationMs: a.reduce((t, x) => t + x.ms, 0), total: a.length, correct: a.filter((x) => x.ok).length,
      avgMs: Math.round(mean(a.map((x) => x.ms))), score: sessionScore(a, run.speedScore), attempts: a,
    });
  });
  const [stopping, setStopping] = useState(false);
  useEffect(() => {
    if (done || stopping) finish();
  }, [done, stopping]);

  // Hides the mobile tab bar (globals.css), which would cover the answer buttons.
  useEffect(() => {
    document.documentElement.dataset.training = "";
    return () => { delete document.documentElement.dataset.training; };
  }, []);

  // Fullscreen: always covers the page; also uses the browser's fullscreen where it exists.
  const toggleFocus = () => {
    if (focus) {
      setFocus(false);
      if (document.fullscreenElement) void document.exitFullscreen();
    } else {
      setFocus(true);
      root.current?.requestFullscreen?.().catch(() => {});
    }
  };
  useEffect(() => {
    const sync = () => !document.fullscreenElement && setFocus(false);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);

  useKeys((key) => {
    if (key === "f" || key === "F") toggleFocus();
    else if (key === "Enter" && resting) next();
    else if (key === " " && resting) next();
    else if (key === " " && q?.input.type === "flash" && asking) setRevealedMs(elapsed());
    else if (revealedMs !== null && key === "1") submit("known");
    else if (revealedMs !== null && key === "2") submit("missed");
    else return false;
    return true;
  });

  if (!q) return null;
  const right = state.attempts.filter((a) => a.ok).length;
  const last = state.current.at(-1);

  return (
    <div ref={root} className={cx("bg-bg", focus && "fixed inset-0 z-50 overflow-y-auto p-4 sm:p-8")}>
      <div className="mx-auto max-w-3xl">
        <div className="mb-3 flex items-center gap-3">
          <span className="tnum text-sm text-muted">{state.e + 1} / {state.queue.length}</span>
          <span className="min-w-0 flex-1 truncate text-sm text-muted">{L(KIND_LABEL[q.kind])}</span>
          {options.timer && <Clock key={step} elapsed={elapsed} limit={limit} running={asking} />}
          <Button variant="ghost" size="sm" aria-label={focus ? L("Exit fullscreen (F)", "Salir de pantalla completa (F)") : L("Fullscreen (F)", "Pantalla completa (F)")} onClick={toggleFocus}>
            {focus ? <Shrink size={18} /> : <Expand size={18} />}
          </Button>
          <Button variant="ghost" size="sm" onClick={() => setStopping(true)}>{L("End", "Terminar")}</Button>
        </div>
        <Progress value={state.e / state.queue.length} label={L("Session progress", "Progreso de la sesión")} />
        {options.showStats && (
          <div className="tnum mt-3 flex flex-wrap gap-x-5 gap-y-1 text-sm text-muted">
            <span>{L("Correct", "Aciertos")} <b className="text-ink">{right}</b></span>
            <span>{L("Wrong", "Fallos")} <b className="text-ink">{state.attempts.length - right}</b></span>
            <span>{L("Accuracy", "Precisión")} <b className="text-ink">{pct(state.attempts.length ? right / state.attempts.length : null)}</b></span>
            <span>{L("Average", "Media")} <b className="text-ink">{formatMs(state.attempts.length ? mean(state.attempts.map((a) => a.ms)) : null)}</b></span>
          </div>
        )}

        {state.phase === "exercise" ? (
          <ExerciseSummary questions={state.queue[state.e]} attempts={state.current} speedScore={run.speedScore} />
        ) : (
          <div key={step} className="animate-deal">
            <div className="grid min-h-44 place-items-center py-5 sm:min-h-64 sm:py-8">
              <QuestionDisplay display={q.display} revealed={!asking} />
            </div>
            <p className="mb-5 text-center text-lg font-medium sm:text-xl">{L(q.prompt)}</p>
          </div>
        )}

        <div aria-live="polite">
          {error && <p className="mb-4 text-center text-bad">{error}</p>}
          {state.phase === "feedback" && last && <Feedback q={q} a={last} />}
        </div>

        {resting ? (
          <div className="mt-6 text-center">
            <Button variant="primary" size="lg" onClick={next}>{L("Continue", "Continuar")} <kbd className="text-sm font-normal opacity-70">Enter</kbd></Button>
          </div>
        ) : q.input.type === "flash" ? (
          <div className="text-center">
            {asking ? (
              <Button variant="primary" size="lg" onClick={() => setRevealedMs(elapsed())}>{L("Reveal", "Mostrar")} <kbd className="text-sm font-normal opacity-70">{L("Space", "Espacio")}</kbd></Button>
            ) : (
              <div className="animate-deal">
                <div className="display mb-6 text-5xl">{q.solution}</div>
                <div className="flex justify-center gap-3">
                  <Button size="lg" onClick={() => submit("known")}><Check className="text-good" size={20} /> {L("I knew it", "La sabía")}</Button>
                  <Button size="lg" onClick={() => submit("missed")}><X className="text-bad" size={20} /> {L("I missed it", "No la sabía")}</Button>
                </div>
              </div>
            )}
          </div>
        ) : q.input.type === "card" ? (
          <CardInput key={step} input={q.input} onSubmit={submit} autoSubmit={settings.autoSubmit} />
        ) : q.input.type === "number" ? (
          <NumberPad key={step} input={q.input} onSubmit={submit} />
        ) : (
          <ChoiceInput key={step} input={q.input} onSubmit={submit} />
        )}
      </div>
    </div>
  );
}

const optionsOf = (q: Question) => (q.input.type === "choice" ? q.input.options : q.input.type === "card" ? q.input.specials : undefined);

/** The same note in both languages, "English | Español". */
function SolutionNote({ q }: { q: Question }) {
  const L = useL();
  return q.note ? <p className="mt-2 text-sm text-muted">{L(pickText(q.note, "en"), pickText(q.note, "es"))}</p> : null;
}

function Feedback({ q, a }: { q: Question; a: Attempt }) {
  const L = useL();
  return (
    <div className={cx("mx-auto max-w-md animate-deal rounded-2xl border bg-surface p-4", a.ok ? "border-good" : "border-bad")}>
      <div className="flex items-center gap-4">
      {a.ok ? <Check size={30} className="shrink-0 text-good" aria-hidden /> : <X size={30} className="shrink-0 text-bad" aria-hidden />}
      <div className="flex-1">
        <div className="font-semibold">
          {a.ok ? L("Correct", "Correcto") : a.given === null ? L("Out of time", "Se acabó el tiempo") : L("Not quite", "Incorrecto")}
        </div>
        {!a.ok && a.given !== null && a.given !== "missed" && (
          <div className="text-sm text-muted">{L("You answered", "Respondiste")} {answerLabel(a.given, optionsOf(q))}</div>
        )}
      </div>
      <div className="text-right">
        <div className="text-2xl font-semibold">{q.solution}</div>
        <div className="tnum text-sm text-muted">{formatMs(a.ms)}</div>
      </div>
      </div>
      <SolutionNote q={q} />
    </div>
  );
}

/** End of an ACAAN exercise: each stage with its answer, solution and time. */
function ExerciseSummary({ questions, attempts, speedScore }: { questions: Question[]; attempts: Attempt[]; speedScore: boolean }) {
  const L = useL();
  const first = questions[0];
  return (
    <div className="mt-6 animate-deal rounded-2xl bg-surface p-5 sm:p-6">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-4">
        <h2 className="text-xl">{L("Exercise result", "Resultado del ejercicio")}</h2>
        <div className="tnum flex gap-6 text-sm text-muted">
          <span>{L("Time", "Tiempo")} <b className="text-lg text-ink">{formatMs(attempts.reduce((t, a) => t + a.ms, 0))}</b></span>
          <span>{L("Score", "Puntos")} <b className="text-lg text-ink">{sessionScore(attempts, speedScore)}</b></span>
        </div>
      </div>
      <div className="overflow-x-auto">
        <table className="tnum w-full text-left">
          <thead className="text-sm text-muted">
            <tr>{[L("Stage", "Fase"), L("Your answer", "Tu respuesta"), L("Solution", "Solución"), L("Time", "Tiempo")].map((h) => <th key={h} className="py-2 pr-3 font-medium">{h}</th>)}</tr>
          </thead>
          <tbody>
            {attempts.map((a, i) => (
              <tr key={i} className="border-t border-line">
                <td className="py-3 pr-3">{L(KIND_LABEL[a.kind])}</td>
                <td className="py-3 pr-3">
                  <span className="inline-flex items-center gap-2">
                    {a.ok ? <Check size={18} className="text-good" aria-label={L("Correct", "Correcto")} /> : <X size={18} className="text-bad" aria-label={L("Wrong", "Incorrecto")} />}
                    {answerLabel(a.given, optionsOf(questions[i])) ?? L("no answer", "sin respuesta")}
                  </span>
                </td>
                <td className="py-3 pr-3 font-semibold">{questions[i].solution}</td>
                <td className="py-3">{formatMs(a.ms)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {questions.map((q, i) => <SolutionNote key={i} q={q} />)}
      <p className="mt-3 text-sm text-muted">{cardLabel(first.card!)} · {L("number", "número")} {first.num}</p>
    </div>
  );
}
