"use client";
import { useCallback, useEffect, useState } from "react";
import { Button, Notice, Panel, pct } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import { useL, useLang } from "@/hooks/useLang";
import { StatsView } from "@/modules/statistics/StatsPage";
import type { TrainingSession } from "@/modules/training/types";
import { listUsers, resetProgress, updateUser, type AdminUser } from "@/services/admin";
import { fetchSessions } from "@/services/store";
import { formatDuration } from "@/utils/time";
import { useSave } from "./useSave";

export function UsersAdmin() {
  const L = useL();
  const lang = useLang();
  const { viewer } = useApp();
  const { busy, result, run } = useSave();
  const [users, setUsers] = useState<AdminUser[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<{ user: AdminUser; sessions: TrainingSession[] | null } | null>(null);

  const load = useCallback(() => listUsers().then(setUsers, (e: Error) => setError(e.message)), []);
  useEffect(() => { void load(); }, [load]);

  const change = (u: AdminUser, patch: Partial<Pick<AdminUser, "role" | "status">>) =>
    run(async () => { await updateUser(u.id, patch.role ?? u.role, patch.status ?? u.status); await load(); });
  const show = async (user: AdminUser) => {
    setOpen({ user, sessions: null });
    try {
      const sessions = await fetchSessions(user.id);
      setOpen((o) => (o?.user.id === user.id ? { user, sessions } : o));
    } catch (e) {
      setOpen(null);
      setError((e as Error).message);
    }
  };
  const status = { pending: L("Waiting", "Pendiente"), active: L("Active", "Activo"), blocked: L("Blocked", "Bloqueado") };

  if (error) return <Notice tone="bad">{error}</Notice>;
  if (!users) return <p className="text-muted">{L("Loading users", "Cargando usuarios")}</p>;
  if (open)
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center gap-4"><Button onClick={() => setOpen(null)}>{L("Back to users", "Volver a usuarios")}</Button><h2 className="text-xl">{open.user.display_name || open.user.email}</h2></div>
        {open.sessions ? <StatsView sessions={open.sessions} /> : <p className="text-muted">{L("Loading statistics", "Cargando estadísticas")}</p>}
      </div>
    );
  return (
    <Panel title={users.length === 1 ? L("1 user", "1 usuario") : L(`${users.length} users`, `${users.length} usuarios`)}>
      {result && <div className="mb-4"><Notice tone={result.ok ? "good" : "bad"}>{result.text}</Notice></div>}
      <ul className="divide-y divide-line">
        {[...users].sort((a, b) => +(b.status === "pending") - +(a.status === "pending")).map((u) => {
          const self = u.id === viewer.id;
          return (
            <li key={u.id} className="grid gap-3 py-4 xl:grid-cols-[1fr_15rem_27rem] xl:items-center">
              <div className="min-w-0">
                <div className="truncate font-semibold">{u.display_name || u.email} {self && <span className="font-normal text-muted">({L("you", "tú")})</span>}</div>
                <div className="truncate text-sm text-muted">{u.email} · {status[u.status]}{u.role === "admin" && ` · ${L("Admin", "Administrador")}`}</div>
              </div>
              <div className="tnum text-sm text-muted">
                {u.exercises} {L("exercises", "ejercicios")} · {pct(u.exercises ? u.correct / u.exercises : null)} · {formatDuration(u.duration_ms)}<br />
                {u.last_active ? `${L("Last trained", "Último entreno")} ${new Date(u.last_active).toLocaleDateString(lang)}` : L("Has not trained yet", "Aún no ha entrenado")}
              </div>
              <div className="flex flex-wrap gap-2">
                {!self && u.status !== "active" && <Button size="sm" variant="primary" disabled={busy} onClick={() => change(u, { status: "active" })}>{u.status === "pending" ? L("Approve", "Aprobar") : L("Unblock", "Desbloquear")}</Button>}
                {!self && u.status !== "blocked" && <Button size="sm" disabled={busy} onClick={() => change(u, { status: "blocked" })}>{L("Block", "Bloquear")}</Button>}
                {!self && u.status === "active" && (
                  <Button size="sm" disabled={busy} onClick={() => (u.role === "admin" || confirm(L(`Give ${u.email} full admin access?`, `¿Dar a ${u.email} acceso total de administrador?`))) && change(u, { role: u.role === "admin" ? "user" : "admin" })}>
                    {u.role === "admin" ? L("Remove admin", "Quitar admin") : L("Make admin", "Hacer admin")}
                  </Button>
                )}
                <Button size="sm" onClick={() => void show(u)}>{L("Statistics", "Estadísticas")}</Button>
                <Button size="sm" variant="danger" disabled={busy || !u.sessions}
                  onClick={() => confirm(L(`Delete all training history of ${u.email}? This cannot be undone.`, `¿Borrar todo el historial de ${u.email}? No se puede deshacer.`)) && run(async () => { await resetProgress(u.id); await load(); }, L("Progress reset.", "Progreso borrado."))}>
                  {L("Reset progress", "Borrar progreso")}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>
    </Panel>
  );
}
