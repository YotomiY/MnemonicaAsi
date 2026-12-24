"use client";
import { useState } from "react";
import { useL } from "@/hooks/useLang";

/** Runs an admin action and keeps its outcome for display. */
export function useSave() {
  const L = useL();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const run = async (action: () => Promise<void>, done = L("Saved.", "Guardado.")) => {
    setBusy(true);
    setResult(null);
    try {
      await action();
      setResult({ ok: true, text: done });
    } catch (e) {
      setResult({ ok: false, text: e instanceof Error ? e.message : String(e) });
    } finally {
      setBusy(false);
    }
  };
  return { busy, result, run };
}
