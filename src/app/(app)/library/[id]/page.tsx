import type { Metadata } from "next";
import { ItemPage } from "@/modules/library/ItemPage";

export const metadata: Metadata = { title: "Library" };
export default async function Page({ params }: PageProps<"/library/[id]">) {
  const { id } = await params;
  return <ItemPage key={id} id={decodeURIComponent(id)} />;
}
