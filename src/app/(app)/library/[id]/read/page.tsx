import type { Metadata } from "next";
import { ReaderPage } from "@/modules/library/ReaderPage";

export const metadata: Metadata = { title: "Reader" };
export default async function Page({ params, searchParams }: PageProps<"/library/[id]/read">) {
  const { id } = await params;
  const { page, label, sheet } = await searchParams;
  const target = { page: Number(page) || undefined, label: label ? String(label) : undefined, sheet: Number(sheet) || undefined };
  return <ReaderPage key={`${id}/${page}/${label}/${sheet}`} id={decodeURIComponent(id)} target={target} />;
}
