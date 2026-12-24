"use client";
import { useEffect, useRef, useState } from "react";
import { Button, cx, Field, Notice, Panel, TextInput, Toggle } from "@/components/ui";
import { MarkedBack } from "@/components/QuestionDisplay";
import { cardLabel, parseCard } from "@/data/cards";
import type { ButterflyCard } from "@/data/config";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { hasImage } from "@/modules/butterfly/images";
import { imageSources } from "@/modules/butterfly/logic";
import { removeCardImage, uploadCardImage } from "@/services/admin";
import { useSave } from "./useSave";

const MAX_BYTES = 5 * 1024 * 1024;

export function ButterflyAdmin() {
  const L = useL();
  const { config, saveConfig, viewer } = useApp();
  const cards = config.butterfly;
  const cloud = viewer.kind === "account";
  const { busy, result, run } = useSave();
  const [id, setId] = useState<string | null>(null);
  const [newName, setNewName] = useState("");
  const [images, setImages] = useState<Record<string, boolean>>({});
  const file = useRef<HTMLInputElement>(null);
  const selected = cards.find((c) => c.id === id);

  useEffect(() => {
    let live = true;
    cards.forEach((c) => void hasImage(c).then((ok) => live && setImages((m) => (m[c.id] === ok ? m : { ...m, [c.id]: ok }))));
    return () => { live = false; };
  }, [cards]);

  const patch = (cid: string, p: Partial<ButterflyCard>) => saveConfig("butterfly", cards.map((c) => (c.id === cid ? { ...c, ...p } : c)));
  const name = (c: ButterflyCard) => (c.special ? c.label : cardLabel(c.id));
  const newId = newName.trim().replace(/[^\p{L}\p{N}]+/gu, "_").replace(/^_+|_+$/g, "").normalize("NFD").replace(/[^\w]/g, "");
  const taken = parseCard(newId) !== null || cards.some((c) => c.id.toLowerCase() === newId.toLowerCase());

  const upload = (c: ButterflyCard, f: File) =>
    run(async () => {
      if (!["image/jpeg", "image/png", "image/webp"].includes(f.type)) throw new Error(L("Use a JPEG, PNG or WebP image.", "Usa una imagen JPEG, PNG o WebP."));
      if (f.size > MAX_BYTES) throw new Error(L("The image is larger than 5 MB.", "La imagen pesa más de 5 MB."));
      const url = await uploadCardImage(c.id, f);
      await patch(c.id, { imageUrl: url });
      if (c.imageUrl) await removeCardImage(c.imageUrl).catch(() => {}); // An orphaned file is harmless.
    }, L("Image uploaded.", "Imagen subida."));

  return (
    <div className="grid items-start gap-5 lg:grid-cols-[1.4fr_1fr]">
      <Panel title={L("Cards", "Cartas")} action={<span className="tnum text-sm text-muted">{Object.values(images).filter(Boolean).length}/{cards.length} {L("with image", "con imagen")}</span>}>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(4.6rem,1fr))] gap-2">
          {cards.map((c) => (
            <li key={c.id}>
              <button type="button" aria-pressed={c.id === id} onClick={() => setId(c.id)}
                className={cx("w-full rounded-xl bg-raised px-1 py-2.5 text-center hover:bg-line", c.id === id && "outline-2 outline-accent", !c.enabled && "opacity-50")}>
                <span className="block truncate font-semibold">{name(c)}</span>
                <span className="block text-xs text-muted">{!c.enabled ? L("off", "oculta") : images[c.id] ? L("ready", "lista") : L("no image", "sin imagen")}</span>
              </button>
            </li>
          ))}
        </ul>
        <form className="mt-6 flex items-end gap-3" onSubmit={(e) => {
          e.preventDefault();
          if (!newId || taken) return;
          void run(async () => {
            await saveConfig("butterfly", [...cards, { id: newId, label: newName.trim(), special: true, enabled: true, imageUrl: null, note: "" }]);
            setId(newId);
            setNewName("");
          }, L("Card added.", "Carta añadida."));
        }}>
          <div className="flex-1">
            <Field label={L("Add a special card", "Añadir una carta especial")} error={newId && taken ? L("There is already a card with that name.", "Ya hay una carta con ese nombre.") : null}
              hint={newId ? `${L("Image file", "Archivo de imagen")}: ${newId}.jpeg` : L("For example: Advertising card", "Por ejemplo: Carta publicitaria")}>
              <TextInput value={newName} maxLength={30} onChange={(e) => setNewName(e.target.value)} />
            </Field>
          </div>
          <Button type="submit" className="mb-7" disabled={busy || !newId || taken}>{L("Add", "Añadir")}</Button>
        </form>
      </Panel>
      <Panel title={selected ? name(selected) : L("Card details", "Detalle de la carta")}>
        {result && <div className="mb-4"><Notice tone={result.ok ? "good" : "bad"}>{result.text}</Notice></div>}
        {!selected ? <p className="text-muted">{L("Choose a card to preview and edit it.", "Elige una carta para verla y editarla.")}</p> : (
          <div key={selected.id} className="space-y-4">
            <div className="text-center"><MarkedBack key={selected.imageUrl ?? selected.id} src={imageSources(selected)} exposureMs={0} className="max-h-72!" /></div>
            <Toggle label={L("Use in training", "Usar en el entrenamiento")} checked={selected.enabled} disabled={busy} onChange={(enabled) => void run(() => patch(selected.id, { enabled }))} />
            {cloud ? (
              <div className="flex flex-wrap gap-2">
                <input ref={file} type="file" hidden accept="image/jpeg,image/png,image/webp" onChange={(e) => {
                  const f = e.target.files?.[0];
                  e.target.value = "";
                  if (f) void upload(selected, f);
                }} />
                <Button variant="primary" size="sm" disabled={busy} onClick={() => file.current?.click()}>{images[selected.id] ? L("Replace image", "Cambiar imagen") : L("Upload image", "Subir imagen")}</Button>
                {selected.imageUrl && <Button size="sm" disabled={busy} onClick={() => run(async () => { const old = selected.imageUrl!; await patch(selected.id, { imageUrl: null }); await removeCardImage(old).catch(() => {}); }, L("Uploaded image removed.", "Imagen subida eliminada."))}>{L("Remove uploaded image", "Quitar imagen subida")}</Button>}
              </div>
            ) : <p className="text-sm text-muted">{L("Uploads need Supabase. In local mode, put the file in", "Para subir imágenes hace falta Supabase. En modo local, guarda el archivo en")} public/cards/{selected.id}.jpeg</p>}
            <form className="space-y-4" onSubmit={(e) => {
              e.preventDefault();
              const f = new FormData(e.currentTarget);
              const label = String(f.get("label") ?? "").trim();
              void run(() => patch(selected.id, { note: String(f.get("note") ?? "").trim(), ...(selected.special && label ? { label } : {}) }));
            }}>
              {selected.special && <Field label={L("Name", "Nombre")}><TextInput name="label" required maxLength={30} defaultValue={selected.label} /></Field>}
              <Field label={L("Note", "Nota")} hint={L("Shown only here, for example where the mark is.", "Solo se ve aquí; por ejemplo, dónde está la marca.")}><TextInput name="note" maxLength={200} defaultValue={selected.note} /></Field>
              <Button type="submit" size="sm" disabled={busy}>{L("Save details", "Guardar datos")}</Button>
            </form>
            {selected.special && !["Blank", "Joker", "Joker_2"].includes(selected.id) && (
              <Button size="sm" variant="danger" disabled={busy} onClick={() => confirm(L(`Delete ${selected.label}?`, `¿Eliminar ${selected.label}?`)) && run(async () => {
                await saveConfig("butterfly", cards.filter((c) => c.id !== selected.id));
                if (selected.imageUrl) await removeCardImage(selected.imageUrl).catch(() => {});
              }, L("Card deleted.", "Carta eliminada."))}>{L("Delete card", "Eliminar carta")}</Button>
            )}
          </div>
        )}
      </Panel>
    </div>
  );
}
