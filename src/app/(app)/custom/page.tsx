import type { Metadata } from "next";
import { CustomPage } from "@/modules/training/CustomPage";

export const metadata: Metadata = { title: "Custom session" };
export default function Page() {
  return <CustomPage />;
}
