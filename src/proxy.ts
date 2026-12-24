import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import { DEMO_COOKIE, hasSupabase, SUPABASE_KEY, SUPABASE_URL } from "@/services/supabase/env";

/**
 * First gate: refreshes the session cookie and sends visitors without one to
 * /login. The (app) and admin layouts check again on the server, and the
 * database enforces row level security whatever the browser does.
 */
export async function proxy(request: NextRequest) {
  if (!hasSupabase) return NextResponse.next();

  let response = NextResponse.next({ request });
  const supabase = createServerClient(SUPABASE_URL, SUPABASE_KEY, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (list, headers) => {
        for (const { name, value } of list) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of list) response.cookies.set(name, value, options);
        for (const [k, v] of Object.entries(headers ?? {})) response.headers.set(k, v);
      },
    },
  });
  const { data: { user } } = await supabase.auth.getUser();

  const { pathname, search } = request.nextUrl;
  const open = pathname === "/login" || pathname.startsWith("/auth/");
  if (!user && !open && !request.cookies.has(DEMO_COOKIE)) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = pathname === "/" ? "" : `?next=${encodeURIComponent(pathname + search)}`;
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // Everything except build assets and files with an extension (images, icons).
  matcher: ["/((?!_next/|.*\\.[^/]+$).*)"],
};
