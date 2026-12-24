"use client";
import { Choices, Field, Group, NumberInput, TextInput, Toggle } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import type { ChallengeKind, MnemonicaMode, MnemonicaOptions } from "@/data/settings";
import { MODE_LABEL } from "@/modules/statistics/labels";
import { KIND_LABEL } from "@/modules/training/questions";
import { SharedFields } from "@/modules/settings/SharedFields";
import { selectPositions } from "@/utils/range";

const MODES: MnemonicaMode[] = ["typed", "flashcard", "choice", "timed", "challenge"];
const PRESETS = ["1-10", "10-20", "1-26", "27-52", "1-52"];
const CHALLENGES: ChallengeKind[] = ["mn_next", "mn_prev", "mn_missing", "mn_diff"];

export function MnemonicaFields({ value: v, onChange }: { value: MnemonicaOptions; onChange(p: Partial<MnemonicaOptions>): void }) {
  const L = useL();
  const { config } = useApp();
  const range = selectPositions(v.range);
  const about: Record<MnemonicaMode, string> = {
    typed: L("Recall and enter the answer. No limit.", "Recuerda y escribe la respuesta. Sin límite."),
    flashcard: L("Think of the answer, reveal it, and mark yourself.", "Piensa la respuesta, descúbrela y corrígete."),
    choice: L("Pick from four answers. Harder levels use closer positions.", "Elige entre cuatro. A más dificultad, posiciones más cercanas."),
    timed: L("Answer before the clock runs out.", "Responde antes de que se acabe el tiempo."),
    challenge: L("Neighbours, gaps in a sequence and distances between cards.", "Cartas vecinas, huecos en una secuencia y distancias."),
  };
  return (
    <div className="space-y-5">
      <Group label={L("Exercise", "Ejercicio")} hint={about[v.mode]}>
        <Choices value={v.mode} onChange={(mode) => onChange({ mode })}
          options={MODES.filter((m) => config.global.mnemonicaModes[m]).map((m) => ({ value: m, label: L(MODE_LABEL[m]) }))} />
      </Group>
      {v.mode === "challenge" ? (
        <Group label={L("Challenges", "Desafíos")}>
          <Choices value={v.challenges} options={CHALLENGES.map((k) => ({ value: k, label: L(KIND_LABEL[k]) }))}
            onChange={(k) => {
              const next = v.challenges.includes(k) ? v.challenges.filter((x) => x !== k) : [...v.challenges, k];
              if (next.length) onChange({ challenges: next });
            }} />
        </Group>
      ) : (
        <Group label={L("Direction", "Dirección")}>
          <Choices value={v.direction} onChange={(direction) => onChange({ direction })}
            options={[
              { value: "n2c", label: L("Number → card", "Número → carta") },
              { value: "c2n", label: L("Card → number", "Carta → número") },
              { value: "mixed", label: L("Both, mixed", "Ambas, mezcladas") },
            ]} />
        </Group>
      )}
      {v.mode === "challenge" && v.challenges.includes("mn_diff") && (
        <Group label={L("Position difference", "Diferencia de posiciones")}>
          <Choices value={v.diffMode} onChange={(diffMode) => onChange({ diffMode })}
            options={[{ value: "forward", label: L("Counting forward, wrapping", "Contando hacia delante, en ciclo") }, { value: "absolute", label: L("Plain subtraction", "Resta simple") }]} />
        </Group>
      )}
      {v.mode === "timed" && (
        <Field label={L("Seconds per answer", "Segundos por respuesta")} hint={L("Easy gives 50% more, hard 40% less.", "Fácil da un 50 % más; difícil, un 40 % menos.")}>
          <NumberInput value={v.limitSec} min={1} max={120} onChange={(limitSec) => onChange({ limitSec })} />
        </Field>
      )}
      <div className="space-y-2.5">
        <Field label={L("Positions", "Posiciones")}
          error={range.error ? L(`"${range.error}" is not a position from 1 to 52.`, `"${range.error}" no es una posición del 1 al 52.`) : range.values.length ? null : L("Choose at least one position.", "Elige al menos una posición.")}
          hint={L(`${range.values.length} selected. Combine ranges and single positions: 1-10, 14, 40-52`, `${range.values.length} elegidas. Combina rangos y posiciones sueltas: 1-10, 14, 40-52`)}>
          <TextInput value={v.range} inputMode="text" onChange={(e) => onChange({ range: e.target.value })} />
        </Field>
        <Choices value={v.range} options={PRESETS.map((p) => ({ value: p, label: p }))} onChange={(p) => onChange({ range: p })} />
      </div>
      <Group label={L("Order", "Orden")}>
        <Choices value={v.order} onChange={(order) => onChange({ order })}
          options={[
            { value: "asc", label: L("Ascending", "Ascendente") },
            { value: "desc", label: L("Reverse", "Inverso") },
            { value: "shuffle", label: L("Random, no repeats", "Aleatorio sin repetir") },
            { value: "random", label: L("Fully random", "Totalmente aleatorio") },
          ]} />
      </Group>
      <Toggle label={L("Prioritise what you struggle with", "Priorizar lo que más te cuesta")} hint={L("Uses your history. Applies to the random orders.", "Usa tu historial. Se aplica a los órdenes aleatorios.")}
        checked={v.prioritize} onChange={(prioritize) => onChange({ prioritize })} />
      <SharedFields value={v} onChange={onChange} countLabel={L("Questions per session", "Preguntas por sesión")}
        difficultyHint={L("Affects multiple choice and timed recall.", "Afecta a la opción múltiple y al contrarreloj.")} />
    </div>
  );
}
