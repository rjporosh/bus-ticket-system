"use client";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { ErrorList, Field, Page } from "@/components/ui";
import { login } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { isStaff } from "@/lib/session";

function Form() {
  const { t } = useI18n();
  const router = useRouter();
  const next = useSearchParams().get("next");
  const [username, setU] = useState("");
  const [password, setP] = useState("");
  const [error, setError] = useState<unknown>(null);
  const [busy, setBusy] = useState(false);

  return (
    <Page>
      <div className="mx-auto max-w-md">
        <h1 className="display mb-6 text-4xl">{t("auth.signInTitle")}</h1>
        <form
          className="space-y-4 rounded-2xl border border-line bg-paper p-6"
          onSubmit={async (e) => {
            e.preventDefault(); setBusy(true); setError(null);
            try {
              const s = await login(username.trim(), password);
              router.push(next && next.startsWith("/") ? next : isStaff(s) ? "/admin" : "/trips");
            } catch (err) { setError(err); } finally { setBusy(false); }
          }}
        >
          <Field label={t("auth.username")} value={username} onChange={(e) => setU(e.target.value)} required autoComplete="username" />
          <Field label={t("auth.password")} type="password" value={password} onChange={(e) => setP(e.target.value)} required autoComplete="current-password" />
          <ErrorList error={error} />
          <button className="btn btn-primary w-full" disabled={busy}>{t("auth.signIn")}</button>
        </form>
        <p className="mt-4 text-ink-soft">{t("auth.noAccount")} <Link className="font-semibold text-padma underline" href="/register">{t("auth.register")}</Link></p>
      </div>
    </Page>
  );
}
export default function LoginPage() { return <Suspense><Form /></Suspense>; }
