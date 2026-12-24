import { pickText } from "@/data/acaan";
import type { AppConfig } from "@/data/config";
import { resolveOptions, type AcaanOptions, type MnemonicaOptions, type ModuleId, type ResolvedOptions, type Settings } from "@/data/settings";
import type { AcaanEngine } from "@/modules/acaan/rules";
import type { RunRules } from "./engine";
import { buildQuestion, type QuestionContext } from "./questions";
import type { Question, QuestionSpec, Text } from "./types";

/** Everything the runner needs. */
export interface Run {
  key: string;
  title: Text;
  module: ModuleId | "custom";
  mode: string;
  queue: Question[][];
  rules: RunRules;
  options: ResolvedOptions;
  speedScore: boolean;
}

export interface RunRequest {
  title: Text;
  module: ModuleId | "custom";
  mode: string;
  specs: QuestionSpec[][];
  options: ResolvedOptions;
  answerStyle?: QuestionContext["answerStyle"];
  rules?: Partial<RunRules>;
  speedScore?: boolean;
}

/** Builds the questions of a session. Specs that can no longer be asked are dropped. */
export function createRun(req: RunRequest, config: AppConfig, settings: Settings, acaan: AcaanEngine): Run {
  const ctx: QuestionContext = {
    stack: config.mnemonica,
    butterfly: config.butterfly,
    acaan,
    acaanText: {
      breakQuestion: config.acaan.breakQuestion,
      handlingQuestion: config.acaan.handlingQuestion,
      options: config.acaan.handlingOptions.map((o) => ({ ...o, label: pickText(o.label, settings.lang) })),
    },
    difficulty: req.options.difficulty,
    answerStyle: req.answerStyle ?? "typed",
    diffMode: settings.mnemonica.diffMode,
    rng: Math.random,
  };
  const queue = req.specs.map((group, i) =>
    group.flatMap((s) => {
      const q = buildQuestion(s, ctx);
      return q ? [group.length > 1 ? { ...q, group: `e${i + 1}` } : q] : [];
    }));
  const rules: RunRules = { immediate: true, limitMs: 0, exerciseLimitMs: 0, retryWrong: false, ...req.rules };
  if (!req.options.timer) rules.limitMs = rules.exerciseLimitMs = 0; // Timer off removes limits too.
  return {
    key: crypto.randomUUID(), title: req.title, module: req.module, mode: req.mode,
    queue: queue.filter((g) => g.length), rules, options: req.options, speedScore: req.speedScore ?? false,
  };
}

/** Time allowed per answer in Timed recall is tightened or relaxed by difficulty. */
export const TIME_FACTOR = { easy: 1.5, normal: 1, hard: 0.6 } as const;

export function mnemonicaRequest(o: MnemonicaOptions, s: Settings, specs: QuestionSpec[]): RunRequest {
  const options = resolveOptions(s, o);
  const timed = o.mode === "timed";
  return {
    title: ["Mnemonica", "Mnemónica"], module: "mnemonica", mode: o.mode, specs: specs.map((x) => [x]),
    // Timed recall is meaningless without its clock, so it keeps it.
    options: timed ? { ...options, timer: true } : options,
    answerStyle: o.mode === "flashcard" ? "flash" : o.mode === "choice" ? "choice" : "typed",
    rules: timed ? { limitMs: Math.round(o.limitSec * 1000 * TIME_FACTOR[options.difficulty]) } : {},
    speedScore: timed,
  };
}

export function acaanRequest(o: AcaanOptions, s: Settings, config: AppConfig, specs: QuestionSpec[][]): RunRequest {
  const options = resolveOptions(s, o);
  const limit = o.maxSec || (o.mode === "challenge" ? config.acaan.challengeSeconds[options.difficulty] : 0);
  const untimed = o.mode === "practice" || o.mode === "accuracy" || o.mode === "review";
  return {
    title: ["ACAAN", "ACAAN"], module: "acaan", mode: o.mode, specs,
    options: {
      ...options,
      // Practice hides the clock; speed and challenge always run on it.
      timer: o.mode === "practice" ? false : o.mode === "speed" || o.mode === "challenge" ? true : options.timer,
      autoAdvance: o.mode === "speed" ? true : options.autoAdvance,
    },
    rules: { immediate: o.feedback === "immediate", exerciseLimitMs: untimed ? 0 : limit * 1000, retryWrong: o.mode === "accuracy" },
    speedScore: o.mode === "speed" || o.mode === "challenge",
  };
}

/** Stages of the same exercise are reviewed together, in stage order. */
export function groupMistakes(specs: QuestionSpec[]): QuestionSpec[][] {
  const groups = new Map<string, QuestionSpec[]>();
  specs.forEach((s, i) => {
    const key = s.kind.startsWith("ac_") ? `${s.card}|${s.num}` : `#${i}`;
    groups.set(key, [...(groups.get(key) ?? []), s]);
  });
  const stage = { ac_position: 1, ac_break: 2, ac_handling: 3 } as Record<string, number>;
  return [...groups.values()].map((g) => [...g].sort((a, b) => (stage[a.kind] ?? 0) - (stage[b.kind] ?? 0)));
}
