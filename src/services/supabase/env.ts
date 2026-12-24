export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
/** Publishable key, or the older "anon" key. Both are meant to be public. */
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";

/** Without Supabase the app runs in local mode: no accounts, data stays in the browser. */
export const hasSupabase = Boolean(SUPABASE_URL && SUPABASE_KEY);

export const DEMO_COOKIE = "cmts_demo";
