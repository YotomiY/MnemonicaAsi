"use client";
import { createContext, useContext } from "react";
import type { Lang } from "@/data/settings";

export const LangContext = createContext<Lang>("en");

/**
 * Translations sit next to where they are used: L("Start", "Empezar").
 * Also accepts a pair, for texts that come from data: L(question.prompt).
 */
export function useL() {
  const lang = useContext(LangContext);
  return (en: string | readonly [string, string], es?: string): string =>
    typeof en === "string" ? (lang === "es" ? (es ?? en) : en) : en[lang === "es" ? 1 : 0];
}
export const useLang = () => useContext(LangContext);
