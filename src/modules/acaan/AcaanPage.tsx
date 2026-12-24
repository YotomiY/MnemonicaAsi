"use client";
import Link from "next/link";
import { Button, Notice, PageHeader, Panel } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { resolveOptions } from "@/data/settings";
import { openMistakes } from "@/modules/statistics/compute";
import { acaanRequest, groupMistakes } from "@/modules/training/run";
import { TrainingHost } from "@/modules/training/TrainingHost";
import { selectPositions } from "@/utils/range";
import { AcaanFields } from "./AcaanFields";
import { acaanSpecs } from "./logic";

/** Tells people which stages are locked and why; admins get a link to fix it. */
export function AcaanStatus() {
  const L = useL();
  const { acaan, viewer } = useApp();
  if (acaan.breakReady && acaan.handlingReady) return null;
  const both = !acaan.breakReady && !acaan.handlingReady;
  return (
    <Notice tone="warn">
      <b>{both ? L("Stages 2 and 3 are not configured.", "Las fases 2 y 3 no están configuradas.") : !acaan.breakReady ? L("Stage 2 is not configured.", "La fase 2 no está configurada.") : L("Stage 3 is not configured.", "La fase 3 no está configurada.")}</b>{" "}
      {L("The break and handling rules must come from the routine's own instructions, so the app does not guess them. Stage 1 works now.", "Las reglas de la break y del manejo deben salir de las instrucciones del propio juego, así que la app no las inventa. La fase 1 ya funciona.")}{" "}
      {viewer.isAdmin && <Link href="/admin?tab=acaan" className="font-semibold underline">{L("Enter the rules", "Introducir las reglas")}</Link>}
    </Notice>
  );
}

export function AcaanPage() {
  const L = useL();
  const { config, settings, sessions, acaan, updateSettings } = useApp();
  const o = settings.acaan;
  const available = ([1, 2, 3] as const).filter((s) => s === 1 || (s === 2 ? acaan.breakReady : acaan.handlingReady));
  const stages = o.mode === "challenge" ? available : o.stages.filter((s) => available.includes(s));
  const mistakes = groupMistakes(openMistakes(sessions, "acaan"));
  const valid = config.global.acaanModes[o.mode] &&
    (o.mode === "review" ? mistakes.length > 0 : stages.length > 0 && selectPositions(o.include, o.exclude).values.length > 0);

  return (
    <TrainingHost>
      {(start) => (
        <>
          <PageHeader title="Asi Wind ACAAN">
            {L("A card is named, then a number. Work out the position, the break and the handling.", "Se nombra una carta y un número. Calcula la posición, la break y el manejo.")}
          </PageHeader>
          <div className="space-y-5">
            <AcaanStatus />
            <Panel title={L("Session", "Sesión")}>
              <AcaanFields value={o} onChange={(p) => updateSettings({ acaan: p })} />
              {o.mode === "review" && (
                <p className="mt-5 text-muted">{mistakes.length ? L(`${mistakes.length} exercises to repeat.`, `${mistakes.length} ejercicios por repetir.`) : L("No mistakes to review.", "No hay fallos que repasar.")}</p>
              )}
              <Button variant="primary" size="lg" className="mt-6 w-full sm:w-auto" disabled={!valid}
                onClick={() => start(() => {
                  const { count } = resolveOptions(settings, o);
                  const specs = o.mode === "review" ? mistakes.slice(0, count) : acaanSpecs(config.mnemonica, { ...o, stages }, count);
                  return acaanRequest(o, settings, config, specs);
                })}>
                {L("Start training", "Empezar")}
              </Button>
            </Panel>
          </div>
        </>
      )}
    </TrainingHost>
  );
}
