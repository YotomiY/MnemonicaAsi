/** Only allows redirects to a path on this site. */
export function safeNext(next: string | null | undefined): string {
  if (!next?.startsWith("/")) return "/dashboard";
  try {
    const u = new URL(next, "http://site.invalid");
    return u.origin === "http://site.invalid" ? u.pathname + u.search : "/dashboard";
  } catch {
    return "/dashboard";
  }
}
