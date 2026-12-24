import "server-only";
import { createServerClient } from "@supabase/ssr";
import { cookies } from "next/headers";
import { DEMO_COOKIE, hasSupabase, SUPABASE_KEY, SUPABASE_URL } from "./env";

export async function supabaseServer() {
  const store = await cookies();
  return createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Server components cannot set cookies; proxy.ts refreshes the session instead.
        }
      },
    },
  });
}

export interface Viewer {
  /** account = signed in; demo = trying the app; local = Supabase not configured. */
  kind: "account" | "demo" | "local";
  id: string;
  email: string;
  displayName: string;
  isAdmin: boolean;
}

/** Who is asking, verified on the server. null = nobody; "pending" = no access (yet). */
export async function getViewer(): Promise<Viewer | "pending" | null> {
  if (!hasSupabase) return { kind: "local", id: "local", email: "", displayName: "", isAdmin: true };
  const supabase = await supabaseServer();
  const { data: { user } } = await supabase.auth.getUser();
  if (user) {
    const { data: p } = await supabase
      .from("profiles").select("email, display_name, role, status").eq("id", user.id).maybeSingle();
    if (p?.status !== "active") return "pending";
    return { kind: "account", id: user.id, email: p.email, displayName: p.display_name, isAdmin: p.role === "admin" };
  }
  if ((await cookies()).has(DEMO_COOKIE))
    return { kind: "demo", id: "demo", email: "", displayName: "", isAdmin: false };
  return null;
}
