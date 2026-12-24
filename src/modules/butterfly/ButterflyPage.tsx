"use client";
import { useEffect, useMemo, useState } from "react";
import { Button, Notice, PageHeader, Panel, Progress } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { resolveOptions } from "@/data/settings";
import { butterflySpecs } from "./logic";
import { probeImages } from "./images";
import { ButterflyFields } from "./ButterflyFields";
import { TrainingHost } from "@/modules/training/TrainingHost";
import { itemLabel } from "@/modules/statistics/labels";

export function ButterflyPage() {
  const L = useL();
  const { config, settings, updateSettings, viewer } = useApp();
  const o = settings.butterfly;
  const pool = useMemo(() => config.butterfly.filter((c) => c.enabled && (o.includeSpecials || !c.special)), [config.butterfly, o.includeSpecials]);

  // Cards without an image cannot be trained, so they are found first and left out.
  const [found, setFound] = useState<{ pool: typeof pool; ids: Set<string>; done: boolean } | null>(null);
  useEffect(() => {
    let live = true;
    void probeImages(pool, (ids, done) => live && setFound({ pool, ids: new Set(ids), done }));
    return () => { live = false; };
  }, [pool]);
  const current = found?.pool === pool ? found : null;
  const ready = pool.filter((c) => current?.ids.has(c.id));
  const missing = current?.done ? pool.filter((c) => !current.ids.has(c.id)) : [];

  return (
    <TrainingHost>
      {(start) => (
        <>
          <PageHeader title={L("Butterfly marked deck", "Baraja marcada Butterfly")}>
            {L("Read the marks on the back and name the card. Click the image to zoom in.", "Lee las marcas del dorso y di qué carta es. Pulsa la imagen para ampliarla.")}
          </PageHeader>
          <div className="space-y-5">
            {!current?.done ? (
              <Panel>
                <p className="mb-3 text-sm text-muted">{L("Loading card images", "Cargando imágenes")} · {ready.length}/{pool.length}</p>
                <Progress value={pool.length ? ready.length / pool.length : 0} label={L("Loading card images", "Cargando imágenes")} />
              </Panel>
            ) : missing.length === pool.length ? (
              <Notice tone="warn">
                <b>{L("No card images yet.", "Aún no hay imágenes de cartas.")}</b>{" "}
                {L("Photograph or scan the backs and save them as /public/cards/AS.jpeg, 2S.jpeg, 10D.jpeg, Blank.jpeg, Joker.jpeg, Joker_2.jpeg…", "Fotografía o escanea los dorsos y guárdalos como /public/cards/AS.jpeg, 2S.jpeg, 10D.jpeg, Blank.jpeg, Joker.jpeg, Joker_2.jpeg…")}
                {viewer.kind === "account" && viewer.isAdmin && ` ${L("You can also upload them in Admin → Butterfly.", "También puedes subirlas en Administración → Butterfly.")}`}
              </Notice>
            ) : missing.length > 0 && (
              <Notice tone="warn">
                {L("Skipped because they have no image: ", "Se omiten porque no tienen imagen: ")}
                {missing.map((c) => itemLabel(c.id, config)).join(", ")}
              </Notice>
            )}
            <Panel title={L("Session", "Sesión")}>
              <ButterflyFields value={o} onChange={(p) => updateSettings({ butterfly: p })} />
              <Button variant="primary" size="lg" className="mt-6 w-full sm:w-auto" disabled={!current?.done || !ready.length}
                onClick={() => start(() => {
                  const options = resolveOptions(settings, o);
                  return {
                    title: ["Butterfly", "Butterfly"], module: "butterfly", mode: "identify", options,
                    specs: butterflySpecs(ready, { ...o, includeSpecials: true }, options.count).map((s) => [s]),
                  };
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
