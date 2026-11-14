"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { logout } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useRealtime } from "@/lib/realtime";
import { isStaff, useSession } from "@/lib/session";

function BusMark() {
  return (
    <svg viewBox="0 0 40 40" width="34" height="34" aria-hidden="true">
      <rect x="3" y="6" width="34" height="26" rx="8" fill="#0b4f47" />
      <rect x="8" y="11" width="10" height="8" rx="2" fill="#f4b323" />
      <rect x="22" y="11" width="10" height="8" rx="2" fill="#cfe5e0" />
      <circle cx="12" cy="32" r="4" fill="#12232a" /><circle cx="28" cy="32" r="4" fill="#12232a" />
    </svg>
  );
}

export function SiteHeader() {
  const { t, lang, setLang } = useI18n();
  const session = useSession();
  const { state } = useRealtime();
  const path = usePathname();
  const router = useRouter();

  const link = (href: string, label: string) => (
    <Link href={href} aria-current={path === href || path.startsWith(`${href}/`) ? "page" : undefined}
      className="rounded-full px-3 py-1.5 font-medium hover:bg-padma-soft aria-[current=page]:bg-padma aria-[current=page]:text-white">{label}</Link>
  );

  return (
    <header className="border-b border-line bg-paper/90 backdrop-blur">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 sm:px-6">
        <Link href="/" className="display flex items-center gap-2 text-xl text-padma"><BusMark />{t("brand")}</Link>
        <nav aria-label="Main" className="flex flex-wrap items-center gap-1">
          {link("/trips", t("nav.trips"))}
          {session && link("/tickets", t("nav.tickets"))}
          {isStaff(session) && link("/admin", t("nav.admin"))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {session && (
            <span title={t(`common.connection.${state}`)} className="flex items-center gap-1.5 text-sm text-ink-soft">
              <span className={`inline-block size-2.5 rounded-full ${state === "live" ? "bg-padma" : state === "reconnecting" ? "bg-marigold" : "bg-line"}`} />
              <span className="hidden sm:inline">{t(`common.connection.${state}`)}</span>
            </span>
          )}
          <div role="group" aria-label={t("common.language")} className="flex overflow-hidden rounded-full border border-line">
            {(["en", "bn"] as const).map((l) => (
              <button key={l} onClick={() => setLang(l)} aria-pressed={lang === l} lang={l}
                className="px-3 py-1 text-sm font-semibold aria-pressed:bg-marigold">{l === "en" ? "EN" : "বাংলা"}</button>
            ))}
          </div>
          {session ? (
            <button className="btn btn-ghost !min-h-10 !py-1" onClick={async () => { await logout(); router.push("/"); }}>{t("nav.signOut")}</button>
          ) : (
            <Link className="btn btn-primary !min-h-10 !py-1" href="/login">{t("nav.signIn")}</Link>
          )}
        </div>
      </div>
    </header>
  );
}
