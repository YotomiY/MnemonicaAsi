import type { Metadata } from "next";
import { StatsPage } from "@/modules/statistics/StatsPage";

export const metadata: Metadata = { title: "Statistics" };
export default function Page() {
  return <StatsPage />;
}
