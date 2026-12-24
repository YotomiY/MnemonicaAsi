import { redirect } from "next/navigation";
import { Shell } from "@/components/Shell";
import { AppProvider } from "@/hooks/useApp";
import { getViewer } from "@/services/supabase/server";

/** Every page in this group needs a verified viewer. */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (viewer === "pending") redirect("/pending");
  return (
    <AppProvider viewer={viewer}>
      <Shell>{children}</Shell>
    </AppProvider>
  );
}
