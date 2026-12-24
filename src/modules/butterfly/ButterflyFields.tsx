"use client";
import { Choices, Group, Toggle } from "@/components/ui";
import { useL } from "@/hooks/useLang";
import type { ButterflyOptions } from "@/data/settings";
import { SharedFields } from "@/modules/settings/SharedFields";

export function ButterflyFields({ value, onChange }: { value: ButterflyOptions; onChange(p: Partial<ButterflyOptions>): void }) {
  const L = useL();
  return (
    <div className="space-y-5">
      <Group label={L("Order", "Orden")}>
        <Choices value={value.order} onChange={(order) => onChange({ order })}
          options={[{ value: "random", label: L("Random", "Aleatorio") }, { value: "sequential", label: L("Sequential (A–K by suit)", "Secuencial (A–K por palo)") }]} />
      </Group>
      <Toggle label={L("Include blank card and Jokers", "Incluir carta blanca y Jokers")} checked={value.includeSpecials} onChange={(includeSpecials) => onChange({ includeSpecials })} />
      <SharedFields value={value} onChange={onChange} countLabel={L("Cards per session", "Cartas por sesión")}
        difficultyHint={L("Normal shows the back for 8 s, hard for 2.5 s.", "Normal muestra el dorso 8 s; difícil, 2,5 s.")} />
    </div>
  );
}
