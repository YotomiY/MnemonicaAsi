import type { TrainingSession } from "@/modules/training/types";

/** Quotes a CSV field; a leading = + - @ is neutralised so spreadsheets don't run it. */
function field(v: unknown): string {
  let s = v == null ? "" : String(v);
  if (typeof v === "string" && /^[=+\-@\t]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

/** One row per answer. */
export function sessionsToCsv(sessions: TrainingSession[]): string {
  const head = ["session_id", "started_at", "session_module", "mode", "module", "exercise", "card", "second_card",
    "number", "position", "stage", "answer", "expected", "correct", "response_ms"];
  const rows = sessions.flatMap((s) =>
    s.attempts.map((a) => [s.id, s.startedAt, s.module, s.mode, a.module, a.kind, a.card, a.other, a.num, a.pos,
      a.stage, a.given ?? "timeout", a.expected, a.ok ? 1 : 0, a.ms]));
  return [head, ...rows].map((r) => r.map(field).join(",")).join("\r\n");
}

export function download(name: string, text: string, type: string) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = Object.assign(document.createElement("a"), { href: url, download: name });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
