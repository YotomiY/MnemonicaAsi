import { hasSupabase, SUPABASE_KEY, SUPABASE_URL } from "@/services/supabase/env";

/** Tells the iPhone app which project this site uses. Both values are public: every page of the site carries them. */
export function GET() {
  return hasSupabase ? Response.json({ app: "card-magic", url: SUPABASE_URL, key: SUPABASE_KEY })
    : Response.json({ app: "card-magic", error: "local" }, { status: 404 });
}
