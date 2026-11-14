"use client";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { BookingPanel } from "@/components/BookingPanel";
import { Empty, Page, SelectField, Spinner, Field } from "@/components/ui";
import { api } from "@/lib/api";
import { clock, todayIso } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { Trip } from "@/lib/types";

export default function Counter() {
  const { t, lang } = useI18n();
  const [date, setDate] = useState(todayIso);
  const [trip, setTrip] = useState("");
  const trips = useQuery({ queryKey: ["trips", date], queryFn: () => api.get<Trip[]>("/schedules/trips", { travelDate: date }) });

  return (
    <Page wide>
      <h1 className="display mb-6 text-4xl">{t("admin.counter")}</h1>
      <div className="mb-8 grid max-w-2xl gap-4 sm:grid-cols-2">
        <Field label={t("home.date")} type="date" value={date} min={todayIso()} onChange={(e) => { setDate(e.target.value); setTrip(""); }} />
        <SelectField label={t("nav.trips")} value={trip} onChange={(e) => setTrip(e.target.value)}>
          <option value="" />
          {(trips.data ?? []).map((x) => <option key={x.scheduleId} value={x.scheduleId}>{clock(x.departureTime, lang === "bn" ? "bn-BD" : "en-BD")} · {x.routeName} · {x.busNumber}</option>)}
        </SelectField>
      </div>
      {trips.isLoading ? <Spinner /> : trip ? <BookingPanel key={`${trip}${date}`} scheduleId={trip} date={date} staffMode /> : trips.data?.length === 0 ? <Empty>{t("trips.none")}</Empty> : null}
    </Page>
  );
}
