"use client";
import { Download } from "lucide-react";
import { Button } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { download, sessionsToCsv } from "@/utils/export";
import { dayKey } from "@/utils/time";

export function ExportButtons() {
  const L = useL();
  const { sessions } = useApp();
  const name = `card-magic-history-${dayKey(new Date())}`;
  return (
    <div className="flex gap-2" role="group" aria-label={L("Export history", "Exportar historial")}>
      <Button size="sm" disabled={!sessions.length} onClick={() => download(`${name}.csv`, "\uFEFF" + sessionsToCsv(sessions), "text/csv")}><Download size={16} aria-hidden /> CSV</Button>
      <Button size="sm" disabled={!sessions.length} onClick={() => download(`${name}.json`, JSON.stringify(sessions, null, 2), "application/json")}><Download size={16} aria-hidden /> JSON</Button>
    </div>
  );
}
