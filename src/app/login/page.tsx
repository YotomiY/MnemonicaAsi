import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { LoginForm } from "@/modules/auth/LoginForm";
import { getViewer } from "@/services/supabase/server";
import { safeNext } from "@/utils/safeNext";

export const metadata: Metadata = { title: "Log in" };
export default async function Page({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const viewer = await getViewer();
  const { next, error } = await searchParams;
  if (viewer === "pending") redirect("/pending");
  if (viewer && viewer.kind !== "demo") redirect(safeNext(next));
  return <LoginForm next={safeNext(next)} linkError={error === "link"} />;
}
