"use client";
import { useState } from "react";
import { Button, Field, Notice, TextInput } from "@/components/ui";
import { useL } from "@/hooks/useLang";
import { supabaseBrowser } from "@/services/supabase/client";
import { AuthFrame } from "./AuthFrame";

export function UpdatePasswordForm() {
  return <AuthFrame><Form /></AuthFrame>;
}

function Form() {
  const L = useL();
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <form className="space-y-4" onSubmit={async (e) => {
      e.preventDefault();
      setBusy(true);
      const { error } = await supabaseBrowser().auth.updateUser({ password });
      setBusy(false);
      if (error) setError(error.message);
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- the server layout must run again with the new session
      else window.location.href = "/dashboard";
    }}>
      <h1 className="text-3xl">{L("Choose a new password", "Elige una contraseña nueva")}</h1>
      <Field label={L("New password", "Contraseña nueva")} hint={L("At least 8 characters.", "Al menos 8 caracteres.")}>
        <TextInput type="password" required minLength={8} autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      {error && <Notice tone="bad">{error}</Notice>}
      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>{L("Save password", "Guardar contraseña")}</Button>
    </form>
  );
}
