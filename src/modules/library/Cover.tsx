"use client";
import { cx } from "@/components/ui";
import type { Item } from "./model";

/** First page of the PDF, or a plain cover with the title. */
export function Cover({ book, className }: { book: Item; className?: string }) {
  if (book.cover)
    // eslint-disable-next-line @next/next/no-img-element -- a data URL, nothing to optimise
    return <img src={book.cover} alt="" className={cx("aspect-[5/7] w-full rounded-lg bg-white object-cover object-top", className)} />;
  return (
    <div aria-hidden className={cx("flex aspect-[5/7] w-full flex-col justify-between overflow-hidden rounded-lg border border-line bg-raised p-3", className)}>
      <span className="display text-sm leading-tight [overflow-wrap:anywhere]">{book.name}</span>
      <span className="text-xs font-semibold text-muted">{book.code}</span>
    </div>
  );
}
