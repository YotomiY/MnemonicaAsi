"use client";
import { useEffect, useEffectEvent } from "react";

/**
 * Global key handler for training. Ignores form fields and browser shortcuts,
 * and lets Enter/Space work normally on a button reached with Tab.
 */
export function useKeys(handler: (key: string) => boolean | void, enabled = true) {
  const onKey = useEffectEvent((e: KeyboardEvent) => {
    // Another handler took this key. Without this check, the Enter that submits an
    // answer could also dismiss the feedback it has just produced.
    if (e.defaultPrevented) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    const t = e.target as HTMLElement;
    if (t.closest?.("input, textarea, select, [contenteditable]")) return;
    if ((e.key === "Enter" || e.key === " ") && t.closest?.("button, a, summary")) return;
    if (handler(e.key)) e.preventDefault();
  });
  useEffect(() => {
    if (!enabled) return;
    const l = (e: KeyboardEvent) => onKey(e);
    window.addEventListener("keydown", l);
    return () => window.removeEventListener("keydown", l);
  }, [enabled]);
}

/** Keeps focus off tapped keys, so Enter still submits after a mouse click. */
export const keepFocus = { onMouseDown: (e: React.MouseEvent) => e.preventDefault() };
