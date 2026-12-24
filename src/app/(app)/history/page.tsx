import type { Metadata } from "next";
import { HistoryPage } from "@/modules/statistics/HistoryPage";

export const metadata: Metadata = { title: "History" };
export default function Page() {
  return <HistoryPage />;
}
