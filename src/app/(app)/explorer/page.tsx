import type { Metadata } from "next";
import { ExplorerPage } from "@/modules/mnemonica/ExplorerPage";

export const metadata: Metadata = { title: "Stack explorer" };
export default function Page() {
  return <ExplorerPage />;
}
