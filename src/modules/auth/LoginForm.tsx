"use client";
import { useState } from "react";
import { Button, Field, Notice, TextInput } from "@/components/ui";
import { useL } from "@/hooks/useLang";
import { supabaseBrowser } from "@/services/supabase/client";
import { AuthFrame } from "./AuthFrame";

type Mode = "login" | "signup" | "forgot";

export function LoginForm(props: { next: string; linkError: boolean }) {
  return <AuthFrame><Form {...props} /></AuthFrame>;
}

function Form({ next, linkError }: { next: string; linkError: boolean }) {
  const L = useL();
  const [mode, setMode] = useState<Mode>("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  const explain = (e: { code?: string; message: string }) => {
    switch (e.code) {
      case "invalid_credentials": return L("Wrong email or password.", "Correo o contraseña incorrectos.");
      case "email_not_confirmed": return L("Confirm your email first: open the link we sent you.", "Confirma antes tu correo: abre el enlace que te enviamos.");
      case "user_already_exists": return L("There is already an account with this email. Log in instead.", "Ya existe una cuenta con este correo. Inicia sesión.");
      case "over_email_send_rate_limit":
      case "over_request_rate_limit": return L("Too many attempts. Wait a few minutes and try again.", "Demasiados intentos. Espera unos minutos e inténtalo de nuevo.");
      case "weak_password": return L("Choose a stronger password.", "Elige una contraseña más segura.");
      default: return e.message;
    }
  };

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setInfo(null);
    const { auth } = supabaseBrowser();
    const back = (path: string) => `${location.origin}/auth/callback?next=${encodeURIComponent(path)}`;
    try {
      if (mode === "login") {
        const { error } = await auth.signInWithPassword({ email, password });
        if (error) return setError(explain(error));
        // Full load, so the server sees the new session.
        window.location.href = next;
      } else if (mode === "signup") {
        const { data, error } = await auth.signUp({ email, password, options: { data: { display_name: name.trim() }, emailRedirectTo: back("/dashboard") } });
        if (error) return setError(explain(error));
        // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- the server layout must run again with the new session
        if (data.session) window.location.href = "/dashboard";
        else setInfo(L("Check your email and open the link to finish.", "Revisa tu correo y abre el enlace para terminar."));
      } else {
        const { error } = await auth.resetPasswordForEmail(email, { redirectTo: back("/auth/update-password") });
        if (error) return setError(explain(error));
        setInfo(L("If that account exists, a reset link is on its way.", "Si esa cuenta existe, te llegará un enlace para cambiar la contraseña."));
      }
    } catch {
      setError(L("Could not reach the server. Check your connection.", "No se pudo contactar con el servidor. Revisa tu conexión."));
    } finally {
      setBusy(false);
    }
  }
  const go = (m: Mode) => { setMode(m); setError(null); setInfo(null); };
  const title = { login: L("Log in", "Iniciar sesión"), signup: L("Create account", "Crear cuenta"), forgot: L("Reset password", "Recuperar contraseña") }[mode];

  return (
    <>
      <h1 className="mb-6 text-3xl">{title}</h1>
      {linkError && !error && <div className="mb-4"><Notice tone="warn">{L("That link has expired or was already used. Ask for a new one.", "Ese enlace ha caducado o ya se usó. Pide otro.")}</Notice></div>}
      <form onSubmit={submit} className="space-y-4">
        {mode === "signup" && <Field label={L("Name", "Nombre")}><TextInput value={name} maxLength={60} autoComplete="nickname" onChange={(e) => setName(e.target.value)} /></Field>}
        <Field label={L("Email", "Correo electrónico")}><TextInput type="email" required value={email} autoComplete="email" onChange={(e) => setEmail(e.target.value)} /></Field>
        {mode !== "forgot" && (
          <Field label={L("Password", "Contraseña")} hint={mode === "signup" ? L("At least 8 characters.", "Al menos 8 caracteres.") : undefined}>
            <TextInput type="password" required minLength={mode === "signup" ? 8 : undefined} value={password} autoComplete={mode === "signup" ? "new-password" : "current-password"} onChange={(e) => setPassword(e.target.value)} />
          </Field>
        )}
        {error && <Notice tone="bad">{error}</Notice>}
        {info && <Notice tone="good">{info}</Notice>}
        <Button type="submit" variant="primary" size="lg" className="w-full" disabled={busy}>{mode === "forgot" ? L("Send reset link", "Enviar enlace") : title}</Button>
      </form>
      <div className="mt-4 flex flex-wrap justify-between gap-2 text-sm">
        {mode === "login" ? (
          <>
            <button type="button" className="font-semibold underline" onClick={() => go("signup")}>{L("Create account", "Crear cuenta")}</button>
            <button type="button" className="text-muted underline" onClick={() => go("forgot")}>{L("Forgot your password?", "¿Olvidaste la contraseña?")}</button>
          </>
        ) : <button type="button" className="font-semibold underline" onClick={() => go("login")}>{L("Back to log in", "Volver a iniciar sesión")}</button>}
      </div>
      <form action="/auth/demo" method="post" className="mt-8 border-t border-line pt-6">
        <Button type="submit" className="w-full">{L("Try the demo", "Probar la demo")}</Button>
        <p className="mt-2 text-sm text-muted">{L("No account needed. Progress stays in this browser.", "Sin cuenta. El progreso se queda en este navegador.")}</p>
      </form>
    </>
  );
}
