"use client";
import { BookOpen, ChartLine, Clock, Hash, Eye, House, Layers, ListChecks, LogOut, Menu, RotateCcw, Settings, Shield, Shuffle, X } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { cx } from "./ui";

export function Shell({ children }: { children: React.ReactNode }) {
  const L = useL();
  const path = usePathname();
  const { viewer, config, displayName } = useApp();
  const [menu, setMenu] = useState(false);

  const modules = [
    { id: "butterfly", href: "/butterfly", label: "Butterfly", icon: Eye },
    { id: "mnemonica", href: "/mnemonica", label: L("Mnemonica", "Mnemónica"), icon: Layers },
    { id: "acaan", href: "/acaan", label: "ACAAN", icon: Hash },
  ].filter((m) => config.global.modules[m.id as "butterfly"]);
  const main = [{ href: "/dashboard", label: L("Home", "Inicio"), icon: House }, { href: "/library", label: L("Library", "Biblioteca"), icon: BookOpen }, ...modules];
  const rest = [
    ...(config.global.modules.mnemonica ? [{ href: "/explorer", label: L("Stack explorer", "Explorar la baraja"), icon: ListChecks }] : []),
    { href: "/custom", label: L("Custom session", "Sesión a medida"), icon: Shuffle },
    { href: "/review", label: L("Mistake review", "Repasar errores"), icon: RotateCcw },
    { href: "/stats", label: L("Statistics", "Estadísticas"), icon: ChartLine },
    { href: "/history", label: L("History", "Historial"), icon: Clock },
    { href: "/settings", label: L("Settings", "Ajustes"), icon: Settings },
    ...(viewer.isAdmin ? [{ href: "/admin", label: L("Admin", "Administración"), icon: Shield }] : []),
  ];

  const link = ({ href, label, icon: Icon }: (typeof main)[number]) => {
    const on = path === href || path.startsWith(`${href}/`);
    return (
      <Link key={href} href={href} aria-current={on ? "page" : undefined} onClick={() => setMenu(false)}
        className={cx("flex items-center gap-3 rounded-xl px-3 py-2.5 font-medium transition", on ? "bg-raised text-ink" : "text-muted hover:text-ink")}>
        <Icon size={19} aria-hidden /> {label}
      </Link>
    );
  };
  const account = (
    <div className="text-sm text-muted">
      <div className="truncate px-3 pb-1 font-medium text-ink">
        {displayName || (viewer.kind === "demo" ? L("Demo", "Demo") : viewer.kind === "local" ? L("Local mode", "Modo local") : viewer.email)}
      </div>
      {viewer.kind !== "local" && (
        <form action="/auth/signout" method="post">
          <button className="flex w-full items-center gap-3 rounded-xl px-3 py-2 hover:text-ink">
            <LogOut size={17} aria-hidden /> {viewer.kind === "demo" ? L("Leave demo", "Salir de la demo") : L("Log out", "Cerrar sesión")}
          </button>
        </form>
      )}
    </div>
  );

  return (
    <div className="md:flex">
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col overflow-y-auto border-r border-line p-4 md:flex">
        <div className="display mb-6 px-3 pt-2 text-lg leading-tight">Card Magic<br />Training Suite</div>
        <nav aria-label={L("Main", "Principal")} className="flex flex-1 flex-col gap-0.5">
          {main.map(link)}
          <hr className="my-3 border-line" />
          {rest.map(link)}
        </nav>
        {account}
      </aside>

      <header className="sticky top-0 z-30 flex items-center justify-between border-b border-line bg-bg px-4 py-2.5 md:hidden">
        <span className="display">Card Magic Training</span>
        <button aria-expanded={menu} aria-label={L("Menu", "Menú")} className="p-2" onClick={() => setMenu(!menu)}>
          {menu ? <X size={22} /> : <Menu size={22} />}
        </button>
      </header>
      {menu && (
        <div className="fixed inset-x-0 bottom-0 top-[59px] z-40 overflow-y-auto bg-bg p-4 md:hidden">
          <nav aria-label={L("More", "Más")} className="mb-6 flex flex-col gap-1">{main.map(link)}{rest.map(link)}</nav>
          {account}
        </div>
      )}

      <main className="mx-auto w-full min-w-0 max-w-6xl px-4 pb-28 pt-6 sm:px-8 md:pb-16 md:pt-10">{children}</main>

      <nav aria-label={L("Quick access", "Acceso rápido")} className="tabbar fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-bg pb-[env(safe-area-inset-bottom)] md:hidden">
        {main.map(({ href, label, icon: Icon }) => {
          const on = path === href || path.startsWith(`${href}/`);
          return (
            <Link key={href} href={href} aria-current={on ? "page" : undefined} onClick={() => setMenu(false)}
              className={cx("flex min-w-0 flex-1 flex-col items-center gap-1 py-2.5 text-[11px] font-medium", on ? "text-ink" : "text-muted")}>
              <Icon size={21} aria-hidden /> {label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
