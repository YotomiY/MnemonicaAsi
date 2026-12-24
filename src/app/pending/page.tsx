import { redirect } from "next/navigation";
import { getViewer } from "@/services/supabase/server";

export default async function Page() {
  const viewer = await getViewer();
  if (!viewer) redirect("/login");
  if (viewer !== "pending") redirect("/dashboard");
  return (
    <main className="grid min-h-dvh place-items-center p-6">
      <div className="max-w-md space-y-5">
        <div>
          <h1 className="mb-2 text-3xl">Waiting for access</h1>
          <p className="text-muted">An administrator has to approve this account before you can train. Come back once they have.</p>
        </div>
        <div lang="es">
          <h2 className="mb-1 text-xl">Pendiente de acceso</h2>
          <p className="text-muted">Un administrador tiene que aprobar esta cuenta para que puedas entrenar. Vuelve cuando lo haya hecho.</p>
        </div>
        <div className="flex gap-3">
          {/* A full reload, so access is checked again. */}
          <a href="/dashboard" className="rounded-xl bg-accent px-5 py-2.5 font-semibold text-accent-ink">Check again · Comprobar</a>
          <form action="/auth/signout" method="post"><button className="rounded-xl bg-raised px-5 py-2.5 font-semibold">Log out · Salir</button></form>
        </div>
      </div>
    </main>
  );
}
