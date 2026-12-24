"use client";
import { Field, NumberInput, Select } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import type { Difficulty } from "@/data/acaan";
import type { SharedOptions } from "@/data/settings";

export const useDifficultyLabels = (): Record<Difficulty, string> => {
  const L = useL();
  return { easy: L("Easy", "Fácil"), normal: L("Normal", "Normal"), hard: L("Hard", "Difícil") };
};

/** Session options every module has. Each can follow the general setting or override it. */
export function SharedFields<T extends SharedOptions>({ value, onChange, countLabel, difficultyHint }: {
  value: T; onChange(patch: Partial<SharedOptions>): void; countLabel: string; difficultyHint: string;
}) {
  const L = useL();
  const { settings } = useApp();
  const levels = useDifficultyLabels();
  const general = L("General", "General");
  const triState = (key: "timer" | "sound" | "autoAdvance" | "showStats", label: string) => (
    <Field label={label}>
      <Select value={value[key] === null ? "general" : value[key] ? "on" : "off"}
        onChange={(v) => onChange({ [key]: v === "general" ? null : v === "on" })}
        options={[
          { value: "general", label: `${general} (${settings[key] ? L("on", "sí") : L("off", "no")})` },
          { value: "on", label: L("On", "Sí") },
          { value: "off", label: L("Off", "No") },
        ]} />
    </Field>
  );
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label={countLabel}>
        <NumberInput value={value.count ?? settings.sessionLength} min={1} max={300} onChange={(n) => onChange({ count: n })} />
      </Field>
      <Field label={L("Difficulty", "Dificultad")} hint={difficultyHint}>
        <Select value={value.difficulty ?? "general"} onChange={(v) => onChange({ difficulty: v === "general" ? null : (v as Difficulty) })}
          options={[
            { value: "general", label: `${general} (${levels[settings.difficulty].toLowerCase()})` },
            ...(["easy", "normal", "hard"] as const).map((d) => ({ value: d, label: levels[d] })),
          ]} />
      </Field>
      {triState("timer", L("Timer", "Cronómetro"))}
      {triState("autoAdvance", L("Next question automatically", "Pasar solo a la siguiente"))}
      {triState("sound", L("Sound effects", "Sonidos"))}
      {triState("showStats", L("Live statistics", "Estadísticas en directo"))}
    </div>
  );
}
