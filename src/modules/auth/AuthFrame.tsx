"use client";
import { useSyncExternalStore } from "react";
import { PlayingCard } from "@/components/PlayingCard";
import { LangContext } from "@/hooks/useLang";
import type { Lang } from "@/data/settings";
import { DEFAULT_STACK } from "@/data/mnemonica";

const subscribe = (cb: () => void) => {
  window.addEventListener("cmts:lang", cb);
  return () => window.removeEventListener("cmts:lang", cb);
};
const read = (): Lang => (document.documentElement.lang === "es" ? "es" : "en");

function setLang(lang: Lang) {
  const ui = JSON.parse(localStorage.getItem("cmts:ui") ?? "{}");
  localStorage.setItem("cmts:ui", JSON.stringify({ ...ui, lang }));
  document.documentElement.lang = lang;
  window.dispatchEvent(new Event("cmts:lang"));
}

/** Page frame for the screens outside the app, with a language switch. */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  const lang = useSyncExternalStore(subscribe, read, () => "en" as Lang);
  return (
    <LangContext.Provider value={lang}>
      <main className="grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
        <div className="flex flex-col justify-between gap-8 p-6 sm:p-10 lg:border-r lg:border-line">
          <div className="flex items-center justify-between gap-4">
            <span className="display text-lg">Card Magic Training Suite</span>
            <button type="button" className="rounded-lg px-3 py-1.5 text-sm font-semibold text-muted hover:text-ink" onClick={() => setLang(lang === "en" ? "es" : "en")}>
              {lang === "en" ? "Español" : "English"}
            </button>
          </div>
          <div aria-hidden className="hidden justify-center lg:flex">
            {DEFAULT_STACK.slice(0, 7).map((c, i) => (
              <span key={c} className="-ml-20 text-8xl first:ml-0" style={{ transform: `rotate(${(i - 3) * 7}deg) translateY(${(i - 3) ** 2 * 5}px)` }}><PlayingCard code={c} /></span>
            ))}
          </div>
          <p className="hidden max-w-md text-muted lg:block">
            {lang === "es" ? "Cartas marcadas, Mnemónica y ACAAN. Practica, mide y repite." : "Marked cards, the Mnemonica stack and ACAAN. Practise, measure, repeat."}
          </p>
        </div>
        <div className="flex items-start justify-center p-6 sm:p-10 lg:items-center"><div className="w-full max-w-sm">{children}</div></div>
      </main>
    </LangContext.Provider>
  );
}
