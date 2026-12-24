"use client";
import { useMemo, useState } from "react";
import { Button, Choices, PageHeader, Panel } from "@/components/ui";
import { MODULES, resolveOptions, type ModuleId } from "@/data/settings";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { openMistakes } from "@/modules/statistics/compute";
import { MODULE_LABEL, specLabel } from "@/modules/statistics/labels";
import { groupMistakes } from "./run";
import { TrainingHost } from "./TrainingHost";

const MAX = 40;

export function ReviewPage() {
  const L = useL();
  const { sessions, settings, config } = useApp();
  const [module, setModule] = useState<ModuleId | "all">("all");
  const list = useMemo(() => openMistakes(sessions, module === "all" ? undefined : module), [sessions, module]);
  return (
    <TrainingHost>
      {(start) => (
        <>
          <PageHeader title={L("Mistake review", "Repasar errores")}>
            {L("Everything you last answered wrong. Get it right and it leaves the list.", "Todo lo que fallaste la última vez. Cuando lo aciertes, sale de la lista.")}
          </PageHeader>
          <div className="mb-4">
            <Choices value={module} onChange={(v) => setModule(v)} options={[{ value: "all", label: L("All", "Todo") }, ...MODULES.map((m) => ({ value: m, label: L(MODULE_LABEL[m]) }))]} />
          </div>
          <Panel title={L(`${list.length} to review`, `${list.length} por repasar`)}
            action={<Button variant="primary" disabled={!list.length} onClick={() => start(() => ({
              title: ["Mistake review", "Repaso de errores"], module: module === "all" ? "custom" : module, mode: "review",
              specs: groupMistakes(list.slice(0, MAX)), options: resolveOptions(settings, module === "all" ? { ...settings.mnemonica, difficulty: null } : settings[module]),
            }))}>{list.length > MAX ? L(`Review the latest ${MAX}`, `Repasar las ${MAX} últimas`) : L("Start review", "Empezar repaso")}</Button>}>
            {list.length ? (
              <ul className="grid gap-x-8 sm:grid-cols-2">
                {list.slice(0, MAX).map((m, i) => {
                  const d = specLabel(m, config);
                  return <li key={i} className="flex justify-between gap-3 border-b border-line py-2"><b className="tnum">{d.item}</b><span className="text-sm text-muted">{L(d.type)}</span></li>;
                })}
              </ul>
            ) : <p className="py-6 text-center text-muted">{L("Nothing to review. Well done.", "Nada que repasar. Buen trabajo.")}</p>}
          </Panel>
        </>
      )}
    </TrainingHost>
  );
}
