"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { ErrorList, Field, Page, SelectField, Spinner, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { clock } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { isAdmin, useSession } from "@/lib/session";
import type { Bus, Paged, RouteDto, Schedule, Station } from "@/lib/types";

const DAYS = [["Mon", 1], ["Tue", 2], ["Wed", 4], ["Thu", 8], ["Fri", 16], ["Sat", 32], ["Sun", 64]] as const;
type Tab = "stations" | "routes" | "schedules";

function useList<T>(path: string, key: string) {
  return useQuery({ queryKey: [key], queryFn: () => api.get<Paged<T>>(path, { pageSize: 200 }) });
}

function Create<TBody>({ title, path, body, valid, invalidate, children }: { title: string; path: string; body: TBody; valid: boolean; invalidate: string; children: React.ReactNode }) {
  const { t } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const m = useMutation({ mutationFn: () => api.post(path, body), onSuccess: () => { toast.show("ok", t("common.save")); qc.invalidateQueries({ queryKey: [invalidate] }); } });
  return (
    <form className="h-fit space-y-3 rounded-2xl border border-line bg-paper p-5" onSubmit={(e) => { e.preventDefault(); m.mutate(); }}>
      <h2 className="display text-2xl">{title}</h2>
      {children}
      <ErrorList error={m.error} />
      <button className="btn btn-primary w-full" disabled={m.isPending || !valid}>{t("common.save")}</button>
    </form>
  );
}

export default function Catalog() {
  const { t, num, money, lang } = useI18n();
  const admin = isAdmin(useSession());
  const [tab, setTab] = useState<Tab>("routes");
  const stations = useList<Station>("/stations", "stations");
  const routes = useList<RouteDto>("/routes", "routes");
  const buses = useList<Bus>("/buses", "buses-all");
  const schedules = useList<Schedule>("/schedules", "schedules");
  const locale = lang === "bn" ? "bn-BD" : "en-BD";

  const [st, setSt] = useState({ name: "", city: "", address: "" });
  const [rt, setRt] = useState({ name: "", originStationId: "", destinationStationId: "", distanceKm: "", estimatedDurationMinutes: "" });
  const [sc, setSc] = useState({ busId: "", routeId: "", departureTime: "08:00", arrivalTime: "14:00", days: 127, effectiveFrom: new Date().toISOString().slice(0, 10), fareAmount: "" });

  const stationOptions = (stations.data?.items ?? []).map((s) => <option key={s.id} value={s.id}>{s.name}, {s.city}</option>);

  return (
    <Page wide>
      <h1 className="display mb-4 text-4xl">{t("admin.routes")} · {t("admin.schedules")}</h1>
      <div role="tablist" className="mb-6 flex gap-1">
        {(["stations", "routes", "schedules"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className="rounded-full px-4 py-1.5 font-medium hover:bg-padma-soft aria-selected:bg-padma aria-selected:text-white">{t(`admin.${k}`)}</button>
        ))}
      </div>

      <div className="grid gap-8 lg:grid-cols-[1fr_22rem]">
        <section role="tabpanel">
          {(tab === "stations" ? stations : tab === "routes" ? routes : schedules).isLoading ? <Spinner /> : (
            <ul className="space-y-2">
              {tab === "stations" && stations.data?.items.map((s) => <li key={s.id} className="rounded-xl border border-line bg-paper px-4 py-3"><b>{s.name}</b> · {s.city}</li>)}
              {tab === "routes" && routes.data?.items.map((r) => <li key={r.id} className="rounded-xl border border-line bg-paper px-4 py-3"><b>{r.name}</b><span className="block text-sm text-ink-soft">{num(r.distanceKm)} km · {num(Math.round(r.estimatedDurationMinutes / 60))} h</span></li>)}
              {tab === "schedules" && schedules.data?.items.map((s) => (
                <li key={s.id} className="rounded-xl border border-line bg-paper px-4 py-3">
                  <b>{clock(s.departureTime, locale)}</b> · {s.routeName} · {s.busNumber}
                  <span className="block text-sm text-ink-soft">{money(s.fareAmount)} · {DAYS.filter(([, bit]) => s.daysOfWeek & bit).map(([d]) => d).join(" ")}</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        {admin && tab === "stations" && (
          <Create title={t("admin.stations")} path="/stations" body={st} valid={!!st.name && !!st.city} invalidate="stations">
            <Field label={t("book.name")} value={st.name} onChange={(e) => setSt({ ...st, name: e.target.value })} required />
            <Field label="City" value={st.city} onChange={(e) => setSt({ ...st, city: e.target.value })} required />
            <Field label="Address" value={st.address} onChange={(e) => setSt({ ...st, address: e.target.value })} />
          </Create>
        )}
        {admin && tab === "routes" && (
          <Create title={t("admin.routes")} path="/routes" body={{ ...rt, distanceKm: Number(rt.distanceKm), estimatedDurationMinutes: Number(rt.estimatedDurationMinutes) }} valid={!!rt.name && !!rt.originStationId && !!rt.destinationStationId} invalidate="routes">
            <Field label={t("book.name")} value={rt.name} onChange={(e) => setRt({ ...rt, name: e.target.value })} required />
            <SelectField label={t("home.from")} value={rt.originStationId} onChange={(e) => setRt({ ...rt, originStationId: e.target.value })}><option value="" />{stationOptions}</SelectField>
            <SelectField label={t("home.to")} value={rt.destinationStationId} onChange={(e) => setRt({ ...rt, destinationStationId: e.target.value })}><option value="" />{stationOptions}</SelectField>
            <div className="grid grid-cols-2 gap-3">
              <Field label="km" type="number" min={1} value={rt.distanceKm} onChange={(e) => setRt({ ...rt, distanceKm: e.target.value })} required />
              <Field label="min" type="number" min={1} value={rt.estimatedDurationMinutes} onChange={(e) => setRt({ ...rt, estimatedDurationMinutes: e.target.value })} required />
            </div>
          </Create>
        )}
        {admin && tab === "schedules" && (
          <Create title={t("admin.schedules")} path="/schedules" body={{ ...sc, daysOfWeek: sc.days, fareAmount: Number(sc.fareAmount), effectiveTo: null }} valid={!!sc.busId && !!sc.routeId && !!sc.fareAmount} invalidate="schedules">
            <SelectField label={t("admin.buses")} value={sc.busId} onChange={(e) => setSc({ ...sc, busId: e.target.value })}><option value="" />{buses.data?.items.map((b) => <option key={b.id} value={b.id}>{b.number}</option>)}</SelectField>
            <SelectField label={t("admin.routes")} value={sc.routeId} onChange={(e) => setSc({ ...sc, routeId: e.target.value })}><option value="" />{routes.data?.items.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</SelectField>
            <div className="grid grid-cols-2 gap-3">
              <Field label={t("trips.departs")} type="time" value={sc.departureTime} onChange={(e) => setSc({ ...sc, departureTime: e.target.value })} required />
              <Field label={t("trips.arrives")} type="time" value={sc.arrivalTime} onChange={(e) => setSc({ ...sc, arrivalTime: e.target.value })} required />
            </div>
            <fieldset className="flex flex-wrap gap-2">
              {DAYS.map(([d, bit]) => (
                <label key={d} className="flex items-center gap-1 rounded-full border border-line px-2.5 py-1 has-[:checked]:bg-padma has-[:checked]:text-white">
                  <input type="checkbox" className="sr-only" checked={!!(sc.days & bit)} onChange={() => setSc({ ...sc, days: sc.days ^ bit })} />{d}
                </label>
              ))}
            </fieldset>
            <div className="grid grid-cols-2 gap-3">
              <Field label="From" type="date" value={sc.effectiveFrom} onChange={(e) => setSc({ ...sc, effectiveFrom: e.target.value })} required />
              <Field label={t("trips.fare")} type="number" min={1} value={sc.fareAmount} onChange={(e) => setSc({ ...sc, fareAmount: e.target.value })} required />
            </div>
          </Create>
        )}
      </div>
    </Page>
  );
}
