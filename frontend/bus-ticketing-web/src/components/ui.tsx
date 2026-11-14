"use client";
import { createContext, useCallback, useContext, useId, useState, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes } from "react";
import { ApiError } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

/* ---------- Toasts (polite live region) ---------- */
interface Toast { id: number; kind: "ok" | "error"; text: string }
const ToastCtx = createContext<{ show: (kind: Toast["kind"], text: string) => void } | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const show = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setToasts((t) => [...t.slice(-3), { id, kind, text }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 5500);
  }, []);
  return (
    <ToastCtx.Provider value={{ show }}>
      {children}
      <div role="status" aria-live="polite" className="fixed bottom-4 left-4 right-4 z-50 flex flex-col items-center gap-2 sm:left-auto sm:items-end">
        {toasts.map((t) => (
          <div key={t.id} className={`slip-in max-w-md rounded-xl px-4 py-3 text-base font-medium shadow-lg ${t.kind === "ok" ? "bg-padma text-white" : "bg-hibiscus text-white"}`}>{t.text}</div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}
export function useToast() {
  const v = useContext(ToastCtx);
  if (!v) throw new Error("useToast outside ToastProvider");
  return v;
}

/** Shows every message the server returned for a failed request, not just the first. */
export function ErrorList({ error }: { error: unknown }) {
  if (!error) return null;
  const messages = error instanceof ApiError ? error.all : [error instanceof Error ? error.message : String(error)];
  return (
    <ul role="alert" className="space-y-1 rounded-lg border-l-4 border-hibiscus bg-hibiscus-soft px-4 py-3 text-hibiscus">
      {messages.map((m, i) => <li key={i}>{m}</li>)}
    </ul>
  );
}

export function Spinner({ label }: { label?: string }) {
  const { t } = useI18n();
  return <p role="status" className="py-10 text-center text-ink-soft">{label ?? t("common.loading")}</p>;
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-2xl border-2 border-dashed border-line px-6 py-12 text-center text-ink-soft">{children}</p>;
}

export function Field({ label, error, ...props }: { label: string; error?: string } & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <input id={id} aria-invalid={!!error} aria-describedby={error ? `${id}-e` : undefined} {...props} />
      {error && <small id={`${id}-e`} className="mt-1 block text-hibiscus">{error}</small>}
    </label>
  );
}

export function SelectField({ label, children, ...props }: { label: string; children: ReactNode } & SelectHTMLAttributes<HTMLSelectElement>) {
  const id = useId();
  return (
    <label className="field" htmlFor={id}>
      <span>{label}</span>
      <select id={id} {...props}>{children}</select>
    </label>
  );
}

export function Page({ children, wide }: { children: ReactNode; wide?: boolean }) {
  return <div className={`mx-auto w-full px-4 py-8 sm:px-6 ${wide ? "max-w-7xl" : "max-w-5xl"}`}>{children}</div>;
}
