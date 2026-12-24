"use client";
import { EyeOff, ZoomIn } from "lucide-react";
import { useEffect, useState } from "react";
import { useL } from "@/hooks/useLang";
import type { Display } from "@/modules/training/types";
import { PlayingCard } from "./PlayingCard";
import { cx } from "./ui";

/** Card back. Tries each source in turn and never names the card in its alt text. */
export function MarkedBack({ src, exposureMs, revealed, className }: { src: string[]; exposureMs: number; revealed?: boolean; className?: string }) {
  const L = useL();
  const [n, setN] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [expired, setExpired] = useState(false);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);

  useEffect(() => {
    if (!exposureMs || !loaded) return;
    const t = setTimeout(() => setExpired(true), exposureMs);
    return () => clearTimeout(t);
  }, [exposureMs, loaded]);

  const at = (e: React.MouseEvent) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * 100, y: ((e.clientY - r.top) / r.height) * 100 };
  };
  if (n >= src.length)
    return <div className="grid h-60 place-items-center rounded-2xl border border-dashed border-line px-6 text-muted">{L("Image not found", "Imagen no encontrada")}</div>;
  if (expired && !revealed)
    return (
      <div className="grid h-60 place-items-center gap-2 rounded-2xl border border-dashed border-line px-10 text-center text-muted">
        <span><EyeOff className="mx-auto mb-2" aria-hidden />{L("Time to look is over", "Se acabó el tiempo para mirar")}</span>
      </div>
    );
  return (
    <figure className="relative inline-block overflow-hidden rounded-2xl">
      {/* Plain <img>: next/image would recompress it and blur the marks. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src[n]} alt={L("Back of a marked card", "Dorso de una carta marcada")} draggable={false}
        onError={() => setN(n + 1)} onLoad={() => setLoaded(true)}
        onClick={(e) => setZoom(zoom ? null : at(e))} onMouseMove={(e) => zoom && setZoom(at(e))}
        style={zoom ? { transform: "scale(2.5)", transformOrigin: `${zoom.x}% ${zoom.y}%` } : undefined}
        className={cx("max-h-[44dvh] w-auto max-w-full select-none", zoom ? "cursor-zoom-out" : "cursor-zoom-in", className)} />
      {!zoom && <ZoomIn size={20} aria-hidden className="pointer-events-none absolute bottom-2.5 right-2.5 text-white drop-shadow-[0_1px_3px_rgb(0_0_0/0.9)]" />}
    </figure>
  );
}

const Big = ({ children, label }: { children: React.ReactNode; label: string }) => (
  <div className="text-center">
    <div className="mb-1.5 text-sm text-muted">{label}</div>
    <div className="display tnum text-7xl leading-none sm:text-8xl">{children}</div>
  </div>
);

export function QuestionDisplay({ display: d, revealed }: { display: Display; revealed: boolean }) {
  const L = useL();
  switch (d.type) {
    case "back":
      return <MarkedBack src={d.src} exposureMs={d.exposureMs} revealed={revealed} />;
    case "card":
      return <PlayingCard code={d.card} className="text-7xl sm:text-8xl" />;
    case "number":
      return <Big label={L("Position", "Posición")}>{d.value}</Big>;
    case "pair":
      return (
        <div className="flex items-center gap-5 text-3xl text-muted">
          <PlayingCard code={d.a} className="text-6xl" /> → <PlayingCard code={d.b} className="text-6xl" />
        </div>
      );
    case "sequence":
      return (
        <div className="flex gap-2 sm:gap-4">
          {d.items.map((i) => (
            <div key={i.pos} className="text-center">
              <PlayingCard code={i.card} hidden={!i.card} className="text-[1.65rem] sm:text-5xl" />
              <div className="tnum mt-2 text-sm text-muted">{i.pos}</div>
            </div>
          ))}
        </div>
      );
    case "acaan":
      return (
        <div className="flex items-center gap-8 sm:gap-14">
          <div className="text-center">
            <PlayingCard code={d.card} hidden={!d.card} className="text-6xl sm:text-7xl" />
            {d.pos !== null && <div className="tnum mt-2 text-sm text-muted">{L("Position", "Posición")} {d.pos}</div>}
          </div>
          <Big label={L("Number", "Número")}>{d.num}</Big>
        </div>
      );
  }
}
