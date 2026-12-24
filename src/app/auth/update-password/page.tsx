import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { UpdatePasswordForm } from "@/modules/auth/UpdatePasswordForm";
import { hasSupabase } from "@/services/supabase/env";
import { supabaseServer } from "@/services/supabase/server";

export const metadata: Metadata = { title: "New password" };
export default async function Page() {
  if (!hasSupabase) redirect("/dashboard");
  const { data: { user } } = await (await supabaseServer()).auth.getUser();
  if (!user) redirect("/login?error=link");
  return <UpdatePasswordForm />;
}
