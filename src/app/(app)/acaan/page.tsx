import type { Metadata } from "next";
import { AcaanPage } from "@/modules/acaan/AcaanPage";

export const metadata: Metadata = { title: "ACAAN" };
export default function Page() {
  return <AcaanPage />;
}
