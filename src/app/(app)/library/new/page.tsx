import type { Metadata } from "next";
import { NewItemPage } from "@/modules/library/ItemPage";

export const metadata: Metadata = { title: "New entry" };
export default async function Page({ searchParams }: PageProps<"/library/new">) {
  const { kind, book, page } = await searchParams;
  return <NewItemPage kind={String(kind ?? "")} book={book ? String(book) : undefined} page={Number(page) || undefined} />;
}
