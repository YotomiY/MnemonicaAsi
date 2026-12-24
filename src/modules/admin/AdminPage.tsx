"use client";
import { useState } from "react";
import { Choices, Notice, PageHeader } from "@/components/ui";
import { useApp } from "@/hooks/useApp";
import { useL } from "@/hooks/useLang";
import { AcaanAdmin } from "./AcaanAdmin";
import { ButterflyAdmin } from "./ButterflyAdmin";
import { GlobalAdmin } from "./GlobalAdmin";
import { StackAdmin } from "./StackAdmin";
import { UsersAdmin } from "./UsersAdmin";

type Tab = "users" | "butterfly" | "mnemonica" | "acaan" | "global";

export function AdminPage({ initialTab }: { initialTab?: string }) {
  const L = useL();
  const { viewer } = useApp();
  const cloud = viewer.kind === "account";
  const tabs: { value: Tab; label: string }[] = [
    ...(cloud ? [{ value: "users" as const, label: L("Users", "Usuarios") }] : []),
    { value: "butterfly", label: "Butterfly" },
    { value: "mnemonica", label: L("Mnemonica", "Mnemónica") },
    { value: "acaan", label: "ACAAN" },
    { value: "global", label: L("Global", "Global") },
  ];
  const [tab, setTab] = useState<Tab>(tabs.find((t) => t.value === initialTab)?.value ?? tabs[0].value);
  return (
    <>
      <PageHeader title={L("Admin", "Administración")} />
      {!cloud && <div className="mb-5"><Notice>{L("Local mode: these changes apply only to this browser.", "Modo local: estos cambios solo se aplican en este navegador.")}</Notice></div>}
      <div className="mb-5"><Choices value={tab} options={tabs} onChange={(v) => setTab(v)} /></div>
      {tab === "users" && <UsersAdmin />}
      {tab === "butterfly" && <ButterflyAdmin />}
      {tab === "mnemonica" && <StackAdmin />}
      {tab === "acaan" && <AcaanAdmin />}
      {tab === "global" && <GlobalAdmin />}
    </>
  );
}
