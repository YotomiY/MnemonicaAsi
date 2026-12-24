import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AdminPage } from "@/modules/admin/AdminPage";
import { getViewer } from "@/services/supabase/server";

export const metadata: Metadata = { title: "Admin" };
/** Checked here for the interface; the database checks the role again on every admin action. */
export default async function Page({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const viewer = await getViewer();
  if (!viewer || viewer === "pending" || !viewer.isAdmin) notFound();
  return <AdminPage initialTab={(await searchParams).tab} />;
}
