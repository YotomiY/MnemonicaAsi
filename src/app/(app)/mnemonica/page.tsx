import type { Metadata } from "next";
import { MnemonicaPage } from "@/modules/mnemonica/MnemonicaPage";

export const metadata: Metadata = { title: "Mnemonica" };
export default function Page() {
  return <MnemonicaPage />;
}
