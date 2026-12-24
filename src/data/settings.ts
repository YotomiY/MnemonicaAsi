import type { Difficulty } from "./acaan";
import type { DiffMode } from "./mnemonica";
import type { Order } from "@/utils/random";

export type Lang = "en" | "es";
export type ModuleId = "butterfly" | "mnemonica" | "acaan";
export const MODULES: ModuleId[] = ["butterfly", "mnemonica", "acaan"];

/** Options every module shares. `null` means "use the general setting". */
export interface SharedOptions {
  count: number | null;
  difficulty: Difficulty | null;
  timer: boolean | null;
  sound: boolean | null;
  autoAdvance: boolean | null;
  showStats: boolean | null;
}
export interface ButterflyOptions extends SharedOptions {
  order: "random" | "sequential";
  includeSpecials: boolean;
}
export type MnemonicaMode = "flashcard" | "choice" | "typed" | "timed" | "challenge";
export type Direction = "n2c" | "c2n" | "mixed";
export type ChallengeKind = "mn_next" | "mn_prev" | "mn_missing" | "mn_diff";
export interface MnemonicaOptions extends SharedOptions {
  mode: MnemonicaMode;
  direction: Direction;
  order: Order;
  range: string;
  limitSec: number;
  prioritize: boolean;
  challenges: ChallengeKind[];
  diffMode: DiffMode;
}
export type AcaanMode = "practice" | "speed" | "accuracy" | "challenge" | "review";
export interface AcaanOptions extends SharedOptions {
  mode: AcaanMode;
  stages: (1 | 2 | 3)[];
  order: "random" | "sequential";
  include: string;
  exclude: string;
  numMin: number;
  numMax: number;
  /** Seconds per exercise. 0 = no limit (Challenge mode then uses the admin's limit). */
  maxSec: number;
  feedback: "immediate" | "end";
}

export interface Settings {
  theme: "dark" | "light";
  lang: Lang;
  sound: boolean;
  animations: boolean;
  timer: boolean;
  autoAdvance: boolean;
  /** Submit a card answer as soon as value and suit are both chosen. */
  autoSubmit: boolean;
  showStats: boolean;
  sessionLength: number;
  difficulty: Difficulty;
  goals: Record<ModuleId, number>;
  /** Custom session: how many of each exercise type. "acaan" = full ACAAN exercises. */
  custom: Record<string, number>;
  butterfly: ButterflyOptions;
  mnemonica: MnemonicaOptions;
  acaan: AcaanOptions;
}

const inherit: SharedOptions = {
  count: null, difficulty: null, timer: null, sound: null, autoAdvance: null, showStats: null,
};

export const DEFAULT_SETTINGS: Settings = {
  theme: "dark",
  lang: "en",
  sound: true,
  animations: true,
  timer: true,
  autoAdvance: false,
  autoSubmit: false,
  showStats: true,
  sessionLength: 20,
  difficulty: "normal",
  goals: { butterfly: 20, mnemonica: 30, acaan: 10 },
  custom: { mn_num2card: 5, mn_card2num: 5, mn_diff: 3, acaan: 3 },
  butterfly: { ...inherit, order: "random", includeSpecials: false },
  mnemonica: {
    ...inherit, mode: "typed", direction: "mixed", order: "shuffle", range: "1-52",
    limitSec: 8, prioritize: false, challenges: ["mn_next", "mn_prev", "mn_missing", "mn_diff"], diffMode: "forward",
  },
  acaan: {
    ...inherit, mode: "practice", stages: [1, 2, 3], order: "random", include: "1-52", exclude: "",
    numMin: 1, numMax: 52, maxSec: 0, feedback: "immediate",
  },
};

export type DeepPartial<T> = { [K in keyof T]?: T[K] extends unknown[] ? T[K] : T[K] extends object ? DeepPartial<T[K]> : T[K] };

/** Lays saved settings over the defaults, so settings added in later versions get a value. */
export function mergeSettings(...layers: (DeepPartial<Settings> | null | undefined)[]): Settings {
  const out = structuredClone(DEFAULT_SETTINGS) as Settings;
  for (const layer of layers) {
    if (!layer) continue;
    for (const k of Object.keys(DEFAULT_SETTINGS) as (keyof Settings)[]) {
      const v = layer[k];
      if (v === undefined) continue;
      const nested = typeof out[k] === "object";
      Object.assign(out, { [k]: nested ? { ...(out[k] as object), ...(v as object) } : v });
    }
  }
  return out;
}

export interface ResolvedOptions {
  count: number;
  difficulty: Difficulty;
  timer: boolean;
  sound: boolean;
  autoAdvance: boolean;
  showStats: boolean;
}
export function resolveOptions(s: Settings, o: SharedOptions): ResolvedOptions {
  return {
    count: o.count ?? s.sessionLength,
    difficulty: o.difficulty ?? s.difficulty,
    timer: o.timer ?? s.timer,
    sound: o.sound ?? s.sound,
    autoAdvance: o.autoAdvance ?? s.autoAdvance,
    showStats: o.showStats ?? s.showStats,
  };
}
