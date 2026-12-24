"use client";
import { Choices, Field, Group, NumberInput, TextInput } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import type { AcaanMode, AcaanOptions } from "@/data/settings";
import { SharedFields } from "@/modules/settings/SharedFields";
import { MODE_LABEL } from "@/modules/statistics/labels";
import { selectPositions } from "@/utils/range";

const MODES: AcaanMode[] = ["practice", "speed", "accuracy", "challenge", "review"];

export function AcaanFields({ value: v, onChange }: { value: AcaanOptions; onChange(p: Partial<AcaanOptions>): void }) {
  const L = useL();
  const { config, acaan } = useApp();
  const sel = selectPositions(v.include, v.exclude);
  const about: Record<AcaanMode, string> = {
    practice: L("No clock and no limits.", "Sin reloj ni límites."),
    speed: L("Against the clock; moves on by itself. Faster answers score more.", "A contrarreloj; avanza solo. Cuanto más rápido, más puntos."),
    accuracy: L("Only correct answers count. Missed exercises come back until you get them.", "Solo cuenta acertar. Los ejercicios fallados vuelven hasta que salgan."),
    challenge: L("All stages under one time limit.", "Todas las fases con un único límite de tiempo."),
    review: L("Repeats the exercises you last got wrong.", "Repite los ejercicios que fallaste la última vez."),
  };
  const ready = { 1: true, 2: acaan.breakReady, 3: acaan.handlingReady };
  const names = { 1: L("1 · Position", "1 · Posición"), 2: L("2 · Break", "2 · Break"), 3: L("3 · Handling", "3 · Manejo") };
  return (
    <div className="space-y-5">
      <Group label={L("Mode", "Modo")} hint={about[v.mode]}>
        <Choices value={v.mode} onChange={(mode) => onChange({ mode })}
          options={MODES.filter((m) => config.global.acaanModes[m]).map((m) => ({ value: m, label: L(MODE_LABEL[m]) }))} />
      </Group>
      {v.mode !== "review" && (
        <>
          <Group label={L("Stages", "Fases")} hint={v.mode === "challenge" ? L("Challenge mode always uses every available stage.", "El modo Desafío usa siempre todas las fases disponibles.") : undefined}>
            <Choices value={v.mode === "challenge" ? ([1, 2, 3] as const).filter((s) => ready[s]) : v.stages.filter((s) => ready[s])}
              options={([1, 2, 3] as const).map((s) => ({ value: s, label: names[s], disabled: !ready[s] || v.mode === "challenge" }))}
              onChange={(s) => {
                const next = v.stages.includes(s) ? v.stages.filter((x) => x !== s) : [...v.stages, s];
                if (next.some((x) => ready[x])) onChange({ stages: next });
              }} />
          </Group>
          <Group label={L("Card selection", "Elección de cartas")}>
            <Choices value={v.order} onChange={(order) => onChange({ order })}
              options={[{ value: "random", label: L("Random", "Aleatoria") }, { value: "sequential", label: L("In stack order", "En el orden de la baraja") }]} />
          </Group>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={L("Card positions", "Posiciones de las cartas")} hint={L(`${sel.values.length} cards in play`, `${sel.values.length} cartas en juego`)}
              error={sel.error ? L(`"${sel.error}" is not a position from 1 to 52.`, `"${sel.error}" no es una posición del 1 al 52.`) : sel.values.length ? null : L("No positions left.", "No queda ninguna posición.")}>
              <TextInput value={v.include} onChange={(e) => onChange({ include: e.target.value })} />
            </Field>
            <Field label={L("Leave out positions", "Excluir posiciones")} hint={L("For example 1, 50-52", "Por ejemplo 1, 50-52")}>
              <TextInput value={v.exclude} onChange={(e) => onChange({ exclude: e.target.value })} />
            </Field>
            <Field label={L("Lowest random number", "Número aleatorio mínimo")}>
              <NumberInput value={v.numMin} min={1} max={52} onChange={(numMin) => onChange({ numMin, numMax: Math.max(numMin, v.numMax) })} />
            </Field>
            <Field label={L("Highest random number", "Número aleatorio máximo")}>
              <NumberInput value={v.numMax} min={1} max={52} onChange={(numMax) => onChange({ numMax, numMin: Math.min(numMax, v.numMin) })} />
            </Field>
          </div>
        </>
      )}
      <Group label={L("Show answers", "Mostrar respuestas")}>
        <Choices value={v.feedback} onChange={(feedback) => onChange({ feedback })}
          options={[{ value: "immediate", label: L("After each stage", "Tras cada fase") }, { value: "end", label: L("After the exercise", "Al acabar el ejercicio") }]} />
      </Group>
      {(v.mode === "speed" || v.mode === "challenge") && (
        <Field label={L("Maximum seconds per exercise", "Segundos máximos por ejercicio")}
          hint={v.mode === "challenge" ? L("0 uses the limit for the chosen difficulty.", "0 usa el límite de la dificultad elegida.") : L("0 means no limit.", "0 significa sin límite.")}>
          <NumberInput value={v.maxSec} min={0} max={600} onChange={(maxSec) => onChange({ maxSec })} />
        </Field>
      )}
      <SharedFields value={v} onChange={onChange} countLabel={L("Exercises per session", "Ejercicios por sesión")}
        difficultyHint={L("After stage 1, easy repeats the position and hard hides the card.", "Tras la fase 1, fácil repite la posición y difícil oculta la carta.")} />
    </div>
  );
}
