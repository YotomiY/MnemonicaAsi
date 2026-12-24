"use client";
import { useEffect, useState } from "react";
import { Button, Field, NumberInput, PageHeader, Panel } from "@/components/ui";
import { resolveOptions } from "@/data/settings";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { acaanSpecs } from "@/modules/acaan/logic";
import { probeImages } from "@/modules/butterfly/images";
import { butterflySpecs } from "@/modules/butterfly/logic";
import { mnemonicaSpecs } from "@/modules/mnemonica/logic";
import { shuffle } from "@/utils/random";
import { KIND_LABEL } from "./questions";
import { TrainingHost } from "./TrainingHost";
import type { Kind, QuestionSpec, Text } from "./types";

const MN: Kind[] = ["mn_num2card", "mn_card2num", "mn_next", "mn_prev", "mn_missing", "mn_diff"];

/** Mixes exercise types from every module into one shuffled session. */
export function CustomPage() {
  const L = useL();
  const { settings, config, acaan, updateSettings } = useApp();
  const [images, setImages] = useState<Set<string>>(new Set());
  useEffect(() => {
    let live = true;
    void probeImages(config.butterfly.filter((c) => c.enabled), (ids) => live && setImages(new Set(ids)));
    return () => { live = false; };
  }, [config.butterfly]);

  const on = config.global.modules;
  const rows: { id: string; label: Text; disabled?: boolean }[] = [
    ...(on.butterfly ? [{ id: "bf_identify", label: KIND_LABEL.bf_identify, disabled: !images.size }] : []),
    ...(on.mnemonica ? MN.map((k) => ({ id: k, label: KIND_LABEL[k] })) : []),
    ...(on.acaan ? [{ id: "acaan", label: ["ACAAN, all available stages", "ACAAN, todas las fases disponibles"] as Text }] : []),
  ];
  const count = (id: string) => (rows.find((r) => r.id === id && !r.disabled) ? (settings.custom[id] ?? 0) : 0);
  const total = rows.reduce((n, r) => n + count(r.id), 0);

  const build = (): QuestionSpec[][] => {
    const stack = config.mnemonica;
    const m = settings.mnemonica;
    const each = (specs: QuestionSpec[]) => specs.map((s) => [s]);
    const stages = ([1, 2, 3] as const).filter((s) => s === 1 || (s === 2 ? acaan.breakReady : acaan.handlingReady));
    return shuffle([
      ...each(butterflySpecs(config.butterfly.filter((c) => images.has(c.id)), settings.butterfly, count("bf_identify"))),
      ...each(mnemonicaSpecs(stack, { ...m, mode: "typed", direction: "n2c" }, count("mn_num2card"))),
      ...each(mnemonicaSpecs(stack, { ...m, mode: "typed", direction: "c2n" }, count("mn_card2num"))),
      ...(["mn_next", "mn_prev", "mn_missing", "mn_diff"] as const).flatMap((k) =>
        each(mnemonicaSpecs(stack, { ...m, mode: "challenge", challenges: [k] }, count(k)))),
      ...acaanSpecs(stack, { ...settings.acaan, stages }, count("acaan")),
    ]);
  };

  return (
    <TrainingHost>
      {(start) => (
        <>
          <PageHeader title={L("Custom session", "Sesión a medida")}>
            {L("Choose how many of each. They are mixed at random and your choice is remembered.", "Elige cuántos de cada tipo. Se mezclan al azar y tu elección se recuerda.")}
          </PageHeader>
          <Panel>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rows.map((r) => (
                <Field key={r.id} label={L(r.label)} hint={r.disabled ? L("Needs card images.", "Necesita imágenes de cartas.") : undefined}>
                  <NumberInput value={r.disabled ? 0 : (settings.custom[r.id] ?? 0)} min={0} max={100} disabled={r.disabled} onChange={(n) => updateSettings({ custom: { [r.id]: n } })} />
                </Field>
              ))}
            </div>
            <p className="mt-5 text-sm text-muted">{L(`Mnemonica questions use positions ${settings.mnemonica.range}, as set on the Mnemonica page.`, `Las preguntas de Mnemónica usan las posiciones ${settings.mnemonica.range}, según la página de Mnemónica.`)}</p>
            <Button variant="primary" size="lg" className="mt-5 w-full sm:w-auto" disabled={!total}
              onClick={() => start(() => ({ title: ["Custom", "A medida"], module: "custom", mode: "custom", specs: build(), options: resolveOptions(settings, { ...settings.mnemonica, difficulty: null, timer: null, sound: null, autoAdvance: null, showStats: null }) }))}>
              {L(`Start ${total} exercises`, `Empezar ${total} ejercicios`)}
            </Button>
          </Panel>
        </>
      )}
    </TrainingHost>
  );
}
