"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AuthGate } from "@/components/AuthGate";
import { useI18n } from "@/lib/i18n";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const { t } = useI18n();
  const path = usePathname();
  const items = [
    ["/admin", t("admin.dashboard")], ["/admin/counter", t("admin.counter")], ["/admin/tickets", t("admin.tickets")],
    ["/admin/buses", t("admin.buses")], ["/admin/catalog", `${t("admin.routes")} · ${t("admin.schedules")}`],
  ] as const;
  return (
    <AuthGate staff>
      <div className="mx-auto max-w-7xl px-4 pt-4 sm:px-6">
        <nav aria-label="Admin" className="flex flex-wrap gap-1 border-b border-line pb-3">
          {items.map(([href, label]) => (
            <Link key={href} href={href} aria-current={path === href || (href !== "/admin" && path.startsWith(href)) ? "page" : undefined}
              className="rounded-full px-4 py-1.5 font-medium hover:bg-padma-soft aria-[current=page]:bg-marigold aria-[current=page]:text-ink">{label}</Link>
          ))}
        </nav>
      </div>
      {children}
    </AuthGate>
  );
}
