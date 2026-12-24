import { isRed, parseCard, SUIT_SYMBOL } from "@/data/cards";
import { cx } from "./ui";

/** Card face drawn in CSS. Sized by font-size, so `className="text-5xl"` scales all of it. */
export function PlayingCard({ code, className, hidden }: { code: string | null; className?: string; hidden?: boolean }) {
  const c = code ? parseCard(code) : null;
  const shape = "relative inline-grid align-top aspect-[5/7] h-[2.8em] shrink-0 select-none rounded-[0.18em]";
  if (hidden || !code)
    return (
      <span className={cx(shape, "place-items-center border-2 border-dashed border-line text-muted", className)}>
        <span className="text-[1.1em] font-semibold">?</span>
      </span>
    );
  return (
    <span role="img" aria-label={c ? c.value + SUIT_SYMBOL[c.suit] : code}
      className={cx(shape, "bg-[#fbf8ef] shadow-[0_0.1em_0.4em_rgb(0_0_0/0.35)]", isRed(code) ? "text-[#c8202f]" : "text-[#16181a]", className)}>
      {c ? (
        <>
          <span className="absolute left-[0.18em] top-[0.12em] text-center text-[0.62em] font-bold leading-[0.95] tracking-tighter">
            {c.value}<br />{SUIT_SYMBOL[c.suit]}
          </span>
          <span className="absolute bottom-[0.12em] right-[0.16em] text-[1.35em] leading-none">{SUIT_SYMBOL[c.suit]}</span>
        </>
      ) : (
        <span className="absolute inset-0 grid place-items-center p-1 text-center text-[0.32em] font-bold">{code.replace(/_/g, " ")}</span>
      )}
    </span>
  );
}
