"use client";
import { useQuery } from "@tanstack/react-query";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { TripRow } from "@/components/TripRow";
import { Empty, ErrorList, Page, Spinner } from "@/components/ui";
import { api } from "@/lib/api";
import { addDays, longDate, todayIso } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { Paged, Trip } from "@/lib/types";

function Results() {
  const { t, lang } = useI18n();
  const sp = useSearchParams();
  const date = sp.get("date") ?? todayIso();
  const from = sp.get("from") ?? undefined;
  const to = sp.get("to") ?? undefined;
  const locale = lang === "bn" ? "bn-BD" : "en-BD";

  const q = useQuery({
    queryKey: ["trips", date, from, to],
    queryFn: () => api.get<Paged<Trip>>("/schedules/search/trips", { travelDate: date, originStationId: from, destinationStationId: to, pageSize: 50 }),
    refetchInterval: 20_000,
  });

  const link = (d: string) => `/trips?${new URLSearchParams({ date: d, ...(from ? { from } : {}), ...(to ? { to } : {}) })}`;

  return (
    <Page>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <h1 className="display text-4xl">{t("trips.title", { date: longDate(date, locale) })}</h1>
        <div className="flex gap-2">
          {date > todayIso() && <Link className="btn btn-ghost !min-h-10" href={link(addDays(date, -1))}>{longDate(addDays(date, -1), locale)}</Link>}
          <Link className="btn btn-ghost !min-h-10" href={link(addDays(date, 1))}>{longDate(addDays(date, 1), locale)}</Link>
        </div>
      </div>
      {q.isLoading ? <Spinner /> : q.error ? <ErrorList error={q.error} /> : q.data!.items.length === 0 ? <Empty>{t("trips.none")}</Empty> : (
        <ul className="space-y-3">{q.data!.items.map((trip) => <TripRow key={trip.scheduleId} trip={trip} date={date} />)}</ul>
      )}
    </Page>
  );
}

export default function TripsPage() {
  return <Suspense fallback={<Spinner />}><Results /></Suspense>;
}
