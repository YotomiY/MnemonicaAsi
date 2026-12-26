"use client";
import Link from "next/link";
import { useL } from "@/hooks/useLang";
import { itemUrl, readUrl, refText } from "./labels";
import type { Ref } from "./model";
import { parseBlocks, type Block, type Token } from "./text";
import { useLibrary } from "./useLibrary";

const linkClass = "font-medium underline decoration-muted underline-offset-4 hover:decoration-ink";

/** Opens the book at the page. */
export function RefLink({ value, short }: { value: Ref; short?: boolean }) {
  const L = useL();
  const { lib } = useLibrary();
  return <Link className={linkClass} href={readUrl(value)}>{refText(L, value, lib.byId.get(value.book), short)}</Link>;
}
function Tokens({ list }: { list: Token[] }) {
  return list.map((t, i) => {
    const inner = t.t === "text" ? t.text
      : t.t === "ref" ? <RefLink value={t.ref} short={t.short} />
      : t.t === "url" ? <a className={linkClass} href={t.url} target="_blank" rel="noreferrer">{t.url.replace(/^https?:\/\/(www\.)?/, "")}</a>
      : <Link className="underline decoration-muted decoration-dotted underline-offset-4 hover:decoration-solid" href={itemUrl(t.id)}>{t.text}</Link>;
    const it = t.italic ? <em>{inner}</em> : inner;
    return t.bold ? <strong key={i} className="font-semibold">{it}</strong> : <span key={i}>{it}</span>;
  });
}

export function Blocks({ blocks, own }: { blocks: Block[]; own?: string }) {
  const { lib } = useLibrary();
  const T = ({ s }: { s: string }) => <Tokens list={lib.tokens(s, own)} />;
  return (
    <div className="max-w-[68ch] space-y-3 leading-relaxed">
      {blocks.map((b, i) => {
        if (b.t === "p") return <p key={i} className="whitespace-pre-line">{T({ s: b.text })}</p>;
        if (b.t === "h") return <h3 key={i} className="pt-2 font-semibold">{T({ s: b.text })}</h3>;
        if (b.t === "table") {
          const [head, ...rows] = b.rows;
          return (
            <div key={i} className="overflow-x-auto">
              <table className="tnum w-full text-left text-sm">
                <thead><tr>{head.map((c, j) => <th key={j} className="border-b border-line py-2 pr-4 font-semibold">{T({ s: c })}</th>)}</tr></thead>
                <tbody>{rows.map((r, k) => <tr key={k}>{r.map((c, j) => <td key={j} className="border-b border-line py-2 pr-4 align-top">{T({ s: c })}</td>)}</tr>)}</tbody>
              </table>
            </div>
          );
        }
        const items = b.items.map((x, j) => (
          <li key={j} className="pl-1">{T({ s: x.text })}
            {x.sub.length > 0 && <ul className="mt-1.5 list-disc space-y-1 pl-5 marker:text-muted">{x.sub.map((s, k) => <li key={k}>{T({ s })}</li>)}</ul>}
          </li>
        ));
        return b.t === "ol" ? <ol key={i} className="list-decimal space-y-2 pl-6 marker:font-semibold marker:text-muted">{items}</ol>
          : <ul key={i} className="list-disc space-y-1.5 pl-5 marker:text-muted">{items}</ul>;
      })}
    </div>
  );
}
export const RichText = ({ text, own }: { text: string; own?: string }) => <Blocks blocks={parseBlocks(text)} own={own} />;

/** One line without formatting, for lists. */
export function plainText(text: string | undefined): string {
  return (text ?? "").replace(/\*\*|\[\[|\]\]/g, "").replace(/^(#+|\d+[.)]|[-*•])\s+/gm, "").replace(/\s+/g, " ").trim();
}
