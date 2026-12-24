"use client";
import { createBrowserClient } from "@supabase/ssr";
import { SUPABASE_KEY, SUPABASE_URL } from "./env";

/** Browser client. The library keeps a single shared instance. */
export const supabaseBrowser = () => createBrowserClient(SUPABASE_URL, SUPABASE_KEY);
