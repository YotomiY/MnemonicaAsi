import type { Metadata } from "next";
import { ButterflyPage } from "@/modules/butterfly/ButterflyPage";

export const metadata: Metadata = { title: "Butterfly" };
export default function Page() {
  return <ButterflyPage />;
}
