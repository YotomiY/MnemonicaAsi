"use client";
import { useState } from "react";
import { Button, Choices, Field, Group, NumberInput, PageHeader, Panel, TextInput, Toggle } from "@/components/ui";
import { DEFAULT_SETTINGS, MODULES } from "@/data/settings";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { AcaanFields } from "@/modules/acaan/AcaanFields";
import { ButterflyFields } from "@/modules/butterfly/ButterflyFields";
import { MnemonicaFields } from "@/modules/mnemonica/MnemonicaFields";
import { MODULE_LABEL } from "@/modules/statistics/labels";
import { useDifficultyLabels } from "./SharedFields";

export function SettingsPage() {
  const L = useL();
  const { settings: s, updateSettings, displayName, saveDisplayName, clearSessions, sessions, viewer } = useApp();
  const [name, setName] = useState(displayName);
  const [message, setMessage] = useState<string | null>(null);
  const levels = useDifficultyLabels();
  const attempt = (p: Promise<void>, ok: string) => p.then(() => setMessage(ok), (e: Error) => setMessage(e.message));

  return (
    <>
      <PageHeader title={L("Settings", "Ajustes")}>{L("Changes are saved as you make them.", "Los cambios se guardan al momento.")}</PageHeader>
      <div className="space-y-5">
        <Panel title={L("General", "General")}>
          <div className="space-y-5">
            <form className="flex items-end gap-3" onSubmit={(e) => { e.preventDefault(); void attempt(saveDisplayName(name), L("Name saved.", "Nombre guardado.")); }}>
              <div className="flex-1"><Field label={L("Display name", "Nombre visible")}><TextInput value={name} maxLength={60} autoComplete="nickname" onChange={(e) => setName(e.target.value)} /></Field></div>
              <Button type="submit" disabled={name.trim() === displayName}>{L("Save", "Guardar")}</Button>
            </form>
            {message && <p role="status" className="text-sm">{message}</p>}
            <div className="grid gap-5 sm:grid-cols-2">
              <Group label={L("Language", "Idioma")}>
                <Choices value={s.lang} onChange={(lang) => updateSettings({ lang })} options={[{ value: "en", label: "English" }, { value: "es", label: "Español" }]} />
              </Group>
              <Group label={L("Theme", "Tema")}>
                <Choices value={s.theme} onChange={(theme) => updateSettings({ theme })} options={[{ value: "dark", label: L("Dark", "Oscuro") }, { value: "light", label: L("Light", "Claro") }]} />
              </Group>
              <Group label={L("Default difficulty", "Dificultad por defecto")}>
                <Choices value={s.difficulty} onChange={(difficulty) => updateSettings({ difficulty })} options={(["easy", "normal", "hard"] as const).map((d) => ({ value: d, label: levels[d] }))} />
              </Group>
              <Field label={L("Default session length", "Duración de sesión por defecto")}>
                <NumberInput value={s.sessionLength} min={1} max={300} onChange={(sessionLength) => updateSettings({ sessionLength })} />
              </Field>
            </div>
            <div className="divide-y divide-line">
              <Toggle label={L("Timer", "Cronómetro")} hint={L("Off hides the clock and removes time limits. Response times are still recorded.", "Desactivado oculta el reloj y quita los límites. Los tiempos se siguen registrando.")} checked={s.timer} onChange={(timer) => updateSettings({ timer })} />
              <Toggle label={L("Next question automatically", "Pasar solo a la siguiente")} checked={s.autoAdvance} onChange={(autoAdvance) => updateSettings({ autoAdvance })} />
              <Toggle label={L("Submit a card without confirming", "Responder la carta sin confirmar")} hint={L("Answers as soon as value and suit are chosen.", "Responde en cuanto eliges valor y palo.")} checked={s.autoSubmit} onChange={(autoSubmit) => updateSettings({ autoSubmit })} />
              <Toggle label={L("Statistics while training", "Estadísticas durante el entrenamiento")} checked={s.showStats} onChange={(showStats) => updateSettings({ showStats })} />
              <Toggle label={L("Sound effects", "Sonidos")} checked={s.sound} onChange={(sound) => updateSettings({ sound })} />
              <Toggle label={L("Animations", "Animaciones")} checked={s.animations} onChange={(animations) => updateSettings({ animations })} />
            </div>
          </div>
        </Panel>
        {viewer.kind === "account" && (
          <Panel title={L("iPhone app", "App de iPhone")}>
            <p className="max-w-prose">{L("In the app, open Settings → Sync and sign in with this address and the same email and password. Your library, book PDFs and training history then stay the same on both.", "En la app, abre Ajustes → Sincronización e inicia sesión con esta dirección y el mismo correo y contraseña. Tu biblioteca, los PDF y el historial serán los mismos en ambos.")}</p>
            <p className="mt-3 select-all font-semibold">{typeof window === "undefined" ? "" : location.host}</p>
            <p className="mt-3 text-sm text-muted">{L("Reading this on the iPhone? ", "¿Lees esto en el iPhone? ")}<a className="font-medium text-ink underline underline-offset-4" href={typeof window === "undefined" ? "#" : `cardmagic://connect?site=${encodeURIComponent(location.host)}`}>{L("Open the app with the address filled in", "Abrir la app con la dirección ya escrita")}</a></p>
          </Panel>
        )}
        <Panel title={L("Daily goals", "Objetivos diarios")}>
          <div className="grid gap-4 sm:grid-cols-3">
            {MODULES.map((m) => (
              <Field key={m} label={L(MODULE_LABEL[m])} hint={L("Exercises a day. 0 = no goal.", "Ejercicios al día. 0 = sin objetivo.")}>
                <NumberInput value={s.goals[m]} min={0} max={1000} onChange={(n) => updateSettings({ goals: { [m]: n } })} />
              </Field>
            ))}
          </div>
        </Panel>
        <Panel title={L("Butterfly defaults", "Butterfly por defecto")}><ButterflyFields value={s.butterfly} onChange={(p) => updateSettings({ butterfly: p })} /></Panel>
        <Panel title={L("Mnemonica defaults", "Mnemónica por defecto")}><MnemonicaFields value={s.mnemonica} onChange={(p) => updateSettings({ mnemonica: p })} /></Panel>
        <Panel title={L("ACAAN defaults", "ACAAN por defecto")}><AcaanFields value={s.acaan} onChange={(p) => updateSettings({ acaan: p })} /></Panel>
        <Panel title={L("Keyboard shortcuts", "Atajos de teclado")}>
          <dl className="grid gap-x-8 gap-y-2 text-sm sm:grid-cols-2">
            {[
              ["A 2–9 1/0 J Q K", L("Value (1 or 0 is ten)", "Valor (1 o 0 es el diez)")],
              ["S H D C", L("Spades, hearts, diamonds, clubs", "Picas, corazones, diamantes, tréboles")],
              ["1–9", L("Digits, or choose an option", "Dígitos, o elegir una opción")],
              ["Enter", L("Submit and continue", "Responder y continuar")],
              [L("Space", "Espacio"), L("Reveal a flashcard, then 1 = knew it, 2 = missed it", "Descubrir la tarjeta; luego 1 = la sabía, 2 = no")],
              ["F", L("Fullscreen training", "Entrenar a pantalla completa")],
            ].map(([k, v]) => <div key={k} className="flex gap-3"><dt className="w-32 shrink-0 font-semibold">{k}</dt><dd className="text-muted">{v}</dd></div>)}
          </dl>
        </Panel>
        <Panel title={L("Reset", "Restablecer")}>
          <div className="flex flex-wrap gap-3">
            <Button onClick={() => confirm(L("Restore every setting to its default?", "¿Restaurar todos los ajustes?")) && updateSettings({ ...DEFAULT_SETTINGS, lang: s.lang })}>{L("Restore default settings", "Restaurar ajustes")}</Button>
            <Button variant="danger" disabled={!sessions.length}
              onClick={() => confirm(L("Delete your whole training history? This cannot be undone.", "¿Borrar todo tu historial de entrenamiento? No se puede deshacer.")) && void attempt(clearSessions(), L("History deleted.", "Historial borrado."))}>
              {L("Delete my training history", "Borrar mi historial")}
            </Button>
          </div>
        </Panel>
      </div>
    </>
  );
}
