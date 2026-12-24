import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { MODULES, type ModuleId } from "@/data/settings";
import { StatsPage } from "@/modules/statistics/StatsPage";

export const metadata: Metadata = { title: "Statistics" };
export default async function Page({ params }: { params: Promise<{ module: string }> }) {
  const { module } = await params;
  if (!MODULES.includes(module as ModuleId)) notFound();
  return <StatsPage module={module as ModuleId} />;
}
