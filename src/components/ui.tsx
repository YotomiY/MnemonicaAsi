"use client";
import { useId, useState } from "react";

const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(" ");
export { cx };

type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "ghost" | "danger"; size?: "md" | "lg" | "sm" };
const VARIANT = {
  primary: "bg-accent text-accent-ink hover:opacity-90",
  secondary: "bg-raised text-ink hover:bg-line",
  ghost: "text-muted hover:bg-raised hover:text-ink",
  danger: "bg-raised text-bad hover:bg-line",
};
const SIZE = { sm: "px-3 py-1.5 text-sm rounded-lg", md: "px-4 py-2.5 rounded-xl", lg: "px-6 py-3.5 text-lg rounded-2xl" };
export function Button({ variant = "secondary", size = "md", className, ...p }: ButtonProps) {
  return (
    <button type="button" {...p}
      className={cx("inline-flex items-center justify-center gap-2 font-semibold transition disabled:cursor-not-allowed disabled:opacity-40",
        VARIANT[variant], SIZE[size], className)} />
  );
}

export function Panel({ title, action, children, className }: {
  title?: React.ReactNode; action?: React.ReactNode; children: React.ReactNode; className?: string;
}) {
  return (
    <section className={cx("min-w-0 rounded-2xl bg-surface p-5 sm:p-6", className)}>
      {(title || action) && (
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          {title && <h2 className="text-lg">{title}</h2>}
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function PageHeader({ title, children, action }: { title: string; children?: React.ReactNode; action?: React.ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-2xl">
        <h1 className="text-3xl sm:text-4xl">{title}</h1>
        {children && <p className="mt-2 text-muted">{children}</p>}
      </div>
      {action}
    </header>
  );
}

export function Field({ label, hint, error, children }: { label: string; hint?: string; error?: string | null; children: React.ReactNode }) {
  return (
    <label className="block min-w-0">
      <span className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {error ? <span role="alert" className="mt-1.5 block text-sm text-bad">{error}</span>
        : hint && <span className="mt-1.5 block text-sm text-muted">{hint}</span>}
    </label>
  );
}
/** Like Field, for groups of buttons that must not sit inside a <label>. */
export function Group({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="min-w-0">
      <span id={id} className="mb-1.5 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1.5 block text-sm text-muted">{hint}</span>}
    </div>
  );
}

export const inputClass = "w-full min-w-0 rounded-xl border border-line bg-bg px-3.5 py-2.5 text-base text-ink placeholder:text-muted";
export function TextInput({ className, ...p }: React.InputHTMLAttributes<HTMLInputElement>) {
  return <input {...p} className={cx(inputClass, className)} />;
}

/** Number box that lets you clear and retype, and only reports values inside the limits. */
export function NumberInput({ value, min, max, onChange, ...p }: { value: number; min: number; max: number; onChange(n: number): void }
  & Omit<React.InputHTMLAttributes<HTMLInputElement>, "value" | "min" | "max" | "onChange">) {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <input {...p} type="number" inputMode="numeric" min={min} max={max} className={cx(inputClass, "tnum")}
      value={draft ?? value}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value && Number.isInteger(n) && n >= min && n <= max) onChange(n);
      }}
      onBlur={() => {
        if (draft !== null && draft !== "") {
          const n = Math.round(Number(draft));
          if (Number.isFinite(n)) onChange(Math.min(max, Math.max(min, n)));
        }
        setDraft(null);
      }} />
  );
}

export function Select<T extends string>({ value, options, onChange, ...p }: {
  value: T; options: { value: T; label: string }[]; onChange(v: T): void;
} & Omit<React.SelectHTMLAttributes<HTMLSelectElement>, "value" | "onChange">) {
  return (
    <select {...p} className={inputClass} value={value} onChange={(e) => onChange(e.target.value as T)}>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}

export function Toggle({ label, hint, checked, onChange, disabled }: {
  label: string; hint?: string; checked: boolean; onChange(v: boolean): void; disabled?: boolean;
}) {
  return (
    <label className={cx("flex items-center justify-between gap-4 py-2", disabled && "opacity-50")}>
      <span>
        <span className="block font-medium">{label}</span>
        {hint && <span className="block text-sm text-muted">{hint}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled}
        onChange={(e) => onChange(e.target.checked)} />
      <span aria-hidden className="relative h-7 w-12 shrink-0 rounded-full bg-line transition peer-checked:bg-accent peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent after:absolute after:left-1 after:top-1 after:h-5 after:w-5 after:rounded-full after:bg-muted after:transition peer-checked:after:translate-x-5 peer-checked:after:bg-accent-ink" />
    </label>
  );
}

/** Row of buttons; pass an array value for multi-select. */
export function Choices<T extends string | number>({ value, options, onChange }: {
  value: T | T[]; options: { value: T; label: string; disabled?: boolean }[]; onChange(v: T): void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = Array.isArray(value) ? value.includes(o.value) : value === o.value;
        return (
          <button key={o.value} type="button" aria-pressed={on} disabled={o.disabled} onClick={() => onChange(o.value)}
            className={cx("rounded-xl px-3.5 py-2 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-40",
              on ? "bg-accent text-accent-ink" : "bg-raised hover:bg-line")}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}

export function Stat({ label, value, note }: { label: string; value: React.ReactNode; note?: string }) {
  return (
    <div className="min-w-0">
      <div className="text-sm text-muted">{label}</div>
      <div className="tnum mt-0.5 text-2xl font-semibold">{value}</div>
      {note && <div className="text-sm text-muted">{note}</div>}
    </div>
  );
}

export function Progress({ value, label }: { value: number; label: string }) {
  const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
  return (
    <div role="progressbar" aria-label={label} aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} className="h-1.5 overflow-hidden rounded-full bg-line">
      <div className="h-full rounded-full bg-accent transition-[width] duration-300" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "bad" | "good"; children: React.ReactNode }) {
  const border = { info: "border-line", warn: "border-warn", bad: "border-bad", good: "border-good" }[tone];
  return <div role={tone === "bad" ? "alert" : undefined} className={cx("rounded-xl border bg-raised/50 px-4 py-3 text-sm leading-relaxed", border)}>{children}</div>;
}

export const pct = (x: number | null | undefined) => (x == null ? "–" : `${Math.round(x * 100)}%`);
