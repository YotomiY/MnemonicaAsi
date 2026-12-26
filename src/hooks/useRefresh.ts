"use client";
import { useEffect, useRef } from "react";

/** Runs when the page comes back into view and once a minute while it is open, so changes made on another device appear. */
export function useRefresh(run: () => Promise<unknown>) {
  const latest = useRef(run);
  useEffect(() => { latest.current = run; });
  useEffect(() => {
    let last = Date.now(), busy = false;
    const go = (after: number) => {
      if (busy || document.visibilityState !== "visible" || Date.now() - last < after) return;
      busy = true;
      // Without a connection the page keeps what it has and tries again later.
      latest.current().catch(() => {}).finally(() => { busy = false; last = Date.now(); });
    };
    const back = () => go(3000), t = setInterval(() => go(55_000), 60_000);
    document.addEventListener("visibilitychange", back);
    window.addEventListener("focus", back);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", back); window.removeEventListener("focus", back); };
  }, []);
}
