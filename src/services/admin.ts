"use client";
import { supabaseBrowser } from "./supabase/client";

/** Admin calls. The database checks the caller's role on every one of them. */
export interface AdminUser {
  id: string; email: string; display_name: string; role: "user" | "admin"; status: "pending" | "active" | "blocked";
  created_at: string; sessions: number; exercises: number; correct: number; duration_ms: number; last_active: string | null;
}

const check = (error: { message: string } | null) => {
  if (error) throw new Error(error.message);
};

export async function listUsers(): Promise<AdminUser[]> {
  const { data, error } = await supabaseBrowser().rpc("admin_user_stats");
  check(error);
  return data ?? [];
}
export async function updateUser(id: string, role: AdminUser["role"], status: AdminUser["status"]) {
  check((await supabaseBrowser().rpc("admin_update_user", { target: id, new_role: role, new_status: status })).error);
}
export async function resetProgress(id: string) {
  check((await supabaseBrowser().from("training_sessions").delete().eq("user_id", id)).error);
}
/** Uploads under a new name each time so browsers never show a stale cached image. */
export async function uploadCardImage(cardId: string, file: File): Promise<string> {
  const ext = { "image/png": "png", "image/webp": "webp" }[file.type] ?? "jpeg";
  const path = `${cardId}-${Date.now()}.${ext}`;
  const bucket = supabaseBrowser().storage.from("cards");
  check((await bucket.upload(path, file, { contentType: file.type })).error);
  return bucket.getPublicUrl(path).data.publicUrl;
}
/** Removes an uploaded file; other URLs are ignored. */
export async function removeCardImage(url: string) {
  const path = url.split("/object/public/cards/")[1];
  if (path) check((await supabaseBrowser().storage.from("cards").remove([decodeURIComponent(path)])).error);
}
