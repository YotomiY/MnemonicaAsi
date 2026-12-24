import { NextResponse, type NextRequest } from "next/server";
import { DEMO_COOKIE, hasSupabase } from "@/services/supabase/env";
import { supabaseServer } from "@/services/supabase/server";

export async function POST(request: NextRequest) {
  if (hasSupabase) await (await supabaseServer()).auth.signOut({ scope: "local" });
  const res = NextResponse.redirect(new URL("/login", request.nextUrl.origin), 303);
  res.cookies.delete(DEMO_COOKIE);
  return res;
}
