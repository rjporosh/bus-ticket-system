"use client";
import { useQuery } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { TripRow } from "@/components/TripRow";
import { Empty, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { addDays, clock, todayIso } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useHubEvent } from "@/lib/realtime";
import type { Paged, Station, Ticket, Trip } from "@/lib/types";

export default function Home() {
  const { t, lang, num } = useI18n();
  const router = useRouter();
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [date, setDate] = useState(todayIso);
  const [feed, setFeed] = useState<Ticket[]>([]);
  const locale = lang === "bn" ? "bn-BD" : "en-BD";

  const stations = useQuery({ queryKey: ["stations"], queryFn: () => api.get<Paged<Station>>("/stations", { pageSize: 100, isActive: true }), staleTime: 300_000 });
  const today = todayIso();
  const departures = useQuery({
    queryKey: ["trips", today],
    queryFn: () => api.get<Trip[]>("/schedules/trips", { travelDate: today }),
    refetchInterval: 20_000,
  });

  // Staff and the account that made a booking get the full ticket pushed to them.
  useHubEvent("ticketSold", (tk) => setFeed((f) => [tk, ...f].slice(0, 6)));

  const search = (e: React.FormEvent) => {
    e.preventDefault();
    const q = new URLSearchParams({ date });
    if (from) q.set("from", from);
    if (to) q.set("to", to);
    router.push(`/trips?${q}`);
  };

  const options = stations.data?.items ?? [];
  const upcoming = (departures.data ?? []).slice().sort((a, b) => a.departureTime.localeCompare(b.departureTime));

  return (
    <div className="mx-auto max-w-7xl px-4 pb-16 pt-10 sm:px-6 sm:pt-16">
      <h1 className="display max-w-3xl text-5xl sm:text-7xl">{t("home.headline")}</h1>

      <section aria-label={t("home.search")} className="ticket unroll mt-10 grid md:grid-cols-[72%_28%]">
        <form onSubmit={search} className="grid gap-x-8 gap-y-6 p-6 sm:grid-cols-2 sm:p-10">
          <label className="blank">
            <span>{t("home.from")}</span>
            <select value={from} onChange={(e) => setFrom(e.target.value)}>
              <option value="">{t("home.anywhere")}</option>
              {options.map((s) => <option key={s.id} value={s.id}>{s.name}, {s.city}</option>)}
            </select>
          </label>
          <label className="blank">
            <span>{t("home.to")}</span>
            <select value={to} onChange={(e) => setTo(e.target.value)}>
              <option value="">{t("home.anywhere")}</option>
              {options.filter((s) => s.id !== from).map((s) => <option key={s.id} value={s.id}>{s.name}, {s.city}</option>)}
            </select>
          </label>
          <label className="blank">
            <span>{t("home.date")}</span>
            <input type="date" value={date} min={today} max={addDays(today, 60)} onChange={(e) => setDate(e.target.value)} required />
          </label>
          <div className="flex items-end">
            <button type="submit" className="btn btn-accent w-full text-lg sm:w-auto">{t("home.search")}</button>
          </div>
        </form>

        <aside aria-live="polite" className="border-t-2 border-dashed border-line p-6 md:border-0 md:p-8">
          <h2 className="display text-xl">{t("home.liveTitle")}</h2>
          {feed.length === 0 ? (
            <p className="mt-3 text-ink-soft">{t("home.liveEmpty")}</p>
          ) : (
            <ul className="mt-3 space-y-2">
              {feed.map((tk) => (
                <li key={tk.id} className="slip-in rounded-lg bg-padma-soft px-3 py-2 leading-tight">
                  <span className="display text-lg text-padma">{tk.seatNumber}</span>
                  <span className="ml-2 text-sm text-ink-soft">{tk.routeName}</span>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </section>

      <section className="mt-16" aria-labelledby="today">
        <h2 id="today" className="display mb-5 text-3xl">{t("home.departures")}</h2>
        {departures.isLoading ? <Spinner /> : upcoming.length === 0 ? <Empty>{t("home.noDepartures")}</Empty> : (
          <ul className="space-y-3">{upcoming.map((trip) => <TripRow key={trip.scheduleId} trip={trip} date={today} />)}</ul>
        )}
        <p className="sr-only-live">{upcoming.length ? `${num(upcoming.length)} · ${clock(upcoming[0].departureTime, locale)}` : ""}</p>
      </section>
    </div>
  );
}
