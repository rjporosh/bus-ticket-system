"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ErrorList, Page, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { clock, todayIso } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useHubEvent } from "@/lib/realtime";
import type { DashboardSummary } from "@/lib/types";

function Bar({ value, max, tone = "padma" }: { value: number; max: number; tone?: "padma" | "marigold" }) {
  const pct = max > 0 ? Math.round((value / max) * 100) : 0;
  return (
    <div className="h-3 w-full overflow-hidden rounded-full bg-mist-deep" role="img" aria-label={`${pct}%`}>
      <div className={`h-full rounded-full transition-[width] duration-700 ${tone === "padma" ? "bg-padma" : "bg-marigold"}`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export default function Dashboard() {
  const { t, num, money, lang } = useI18n();
  const qc = useQueryClient();
  const date = todayIso();
  const q = useQuery({ queryKey: ["dashboard", date], queryFn: () => api.get<DashboardSummary>("/dashboard/summary", { date }) });

  // Every sale or cancellation anywhere moves these numbers immediately.
  useHubEvent("ticketSold", () => qc.invalidateQueries({ queryKey: ["dashboard"] }));
  useHubEvent("ticketCancelled", () => qc.invalidateQueries({ queryKey: ["dashboard"] }));

  if (q.isLoading) return <Spinner />;
  if (q.error) return <Page><ErrorList error={q.error} /></Page>;
  const d = q.data!;
  const maxSales = Math.max(1, ...d.routeWiseSales.map((r) => r.totalSales));

  return (
    <Page wide>
      <h1 className="display mb-6 text-4xl">{t("admin.dashboard")}</h1>
      <dl className="grid gap-4 sm:grid-cols-3">
        {([[t("admin.sales"), money(d.totalSales)], [t("admin.sold"), num(d.soldSeats)], [t("admin.free"), num(d.availableSeats)]] as const).map(([label, value]) => (
          <div key={label} className="rounded-2xl border border-line bg-paper p-5">
            <dt className="text-ink-soft">{label}</dt>
            <dd className="display mt-1 text-5xl text-padma" aria-live="polite">{value}</dd>
          </div>
        ))}
      </dl>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section aria-labelledby="by-route">
          <h2 id="by-route" className="display mb-4 text-2xl">{t("admin.byRoute")}</h2>
          <ul className="space-y-4">
            {d.routeWiseSales.map((r) => (
              <li key={r.routeName}>
                <div className="mb-1 flex justify-between"><span>{r.routeName}</span><span className="font-semibold">{money(r.totalSales)}</span></div>
                <Bar value={r.totalSales} max={maxSales} tone="marigold" />
              </li>
            ))}
          </ul>
        </section>
        <section aria-labelledby="by-bus">
          <h2 id="by-bus" className="display mb-4 text-2xl">{t("admin.byBus")}</h2>
          <ul className="space-y-4">
            {d.busWiseSeatStatus.map((b) => (
              <li key={`${b.busNumber}${b.departureTime}`}>
                <div className="mb-1 flex justify-between gap-3">
                  <span>{b.busNumber} · {b.routeName} · {clock(b.departureTime, lang === "bn" ? "bn-BD" : "en-BD")}</span>
                  <span className="whitespace-nowrap font-semibold">{num(b.totalSeats - b.availableSeats)}/{num(b.totalSeats)}</span>
                </div>
                <Bar value={b.totalSeats - b.availableSeats} max={b.totalSeats} />
              </li>
            ))}
          </ul>
        </section>
      </div>
    </Page>
  );
}
