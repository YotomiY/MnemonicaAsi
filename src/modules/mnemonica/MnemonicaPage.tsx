"use client";
import Link from "next/link";
import { Button, PageHeader, Panel } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { resolveOptions } from "@/data/settings";
import { positionWeights, sliceModule } from "@/modules/statistics/compute";
import { mnemonicaRequest } from "@/modules/training/run";
import { TrainingHost } from "@/modules/training/TrainingHost";
import { selectPositions } from "@/utils/range";
import { mnemonicaSpecs } from "./logic";
import { MnemonicaFields } from "./MnemonicaFields";

export function MnemonicaPage() {
  const L = useL();
  const { config, settings, sessions, updateSettings } = useApp();
  const o = settings.mnemonica;
  const valid = selectPositions(o.range).values.length > 0 && config.global.mnemonicaModes[o.mode];
  return (
    <TrainingHost>
      {(start) => (
        <>
          <PageHeader title={L("Mnemonica stack", "Mnemónica")}
            action={<Link href="/explorer" className="rounded-xl bg-raised px-4 py-2.5 font-semibold hover:bg-line">{L("See all 52 cards", "Ver las 52 cartas")}</Link>}>
            {L("Know every card by its number and every number by its card.", "Domina cada carta por su número y cada número por su carta.")}
          </PageHeader>
          <Panel title={L("Session", "Sesión")}>
            <MnemonicaFields value={o} onChange={(p) => updateSettings({ mnemonica: p })} />
            <Button variant="primary" size="lg" className="mt-6 w-full sm:w-auto" disabled={!valid}
              onClick={() => start(() => mnemonicaRequest(o, settings,
                mnemonicaSpecs(config.mnemonica, o, resolveOptions(settings, o).count, Math.random, positionWeights(sliceModule(sessions, "mnemonica")))))}>
              {L("Start training", "Empezar")}
            </Button>
          </Panel>
        </>
      )}
    </TrainingHost>
  );
}
