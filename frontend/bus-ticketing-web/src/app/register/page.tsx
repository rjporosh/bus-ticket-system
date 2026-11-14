"use client";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { ErrorList, Field, Page } from "@/components/ui";
import { ApiError, register } from "@/lib/api";
import { useI18n } from "@/lib/i18n";

export default function RegisterPage() {
  const { t } = useI18n();
  const router = useRouter();
  const [v, setV] = useState({ fullName: "", username: "", email: "", phoneNumber: "", password: "" });
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v) => (e: React.ChangeEvent<HTMLInputElement>) => setV((s) => ({ ...s, [k]: e.target.value }));
  const fieldError = (k: string) => (error instanceof ApiError ? error.fieldErrors[k]?.[0] ?? error.fieldErrors[k[0].toUpperCase() + k.slice(1)]?.[0] : undefined);

  return (
    <Page>
      <div className="mx-auto max-w-md">
        <h1 className="display mb-6 text-4xl">{t("auth.registerTitle")}</h1>
        <form
          className="space-y-4 rounded-2xl border border-line bg-paper p-6"
          onSubmit={async (e) => {
            e.preventDefault(); setBusy(true); setError(null);
            try { await register({ ...v, phoneNumber: v.phoneNumber || undefined }); router.push("/trips"); }
            catch (err) { setError(err); } finally { setBusy(false); }
          }}
        >
          <Field label={t("auth.fullName")} value={v.fullName} onChange={set("fullName")} required autoComplete="name" error={fieldError("fullName")} />
          <Field label={t("auth.username")} value={v.username} onChange={set("username")} required autoComplete="username" error={fieldError("username")} />
          <Field label={t("auth.email")} type="email" value={v.email} onChange={set("email")} required autoComplete="email" error={fieldError("email")} />
          <Field label={t("auth.phone")} inputMode="tel" value={v.phoneNumber} onChange={set("phoneNumber")} autoComplete="tel" error={fieldError("phoneNumber")} />
          <Field label={t("auth.password")} type="password" value={v.password} onChange={set("password")} required autoComplete="new-password" error={fieldError("password")} />
          {/* Every problem the server found, in one place, so nothing needs a second round trip. */}
          <ErrorList error={error} />
          <button className="btn btn-primary w-full" disabled={busy}>{t("auth.register")}</button>
        </form>
        <p className="mt-4 text-ink-soft">{t("auth.haveAccount")} <Link className="font-semibold text-padma underline" href="/login">{t("auth.signIn")}</Link></p>
      </div>
    </Page>
  );
}
