import { NextResponse, type NextRequest } from "next/server";
import { DEMO_COOKIE } from "@/services/supabase/env";

export async function POST(request: NextRequest) {
  const res = NextResponse.redirect(new URL("/dashboard", request.nextUrl.origin), 303);
  res.cookies.set(DEMO_COOKIE, "1", { httpOnly: true, sameSite: "lax", secure: request.nextUrl.protocol === "https:", path: "/", maxAge: 60 * 60 * 24 * 30 });
  return res;
}
