"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useMemo, useState } from "react";
import { api, ApiError } from "@/lib/api";
import { clock, longDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useLiveSeats } from "@/lib/useLiveSeats";
import { isStaff, useSession } from "@/lib/session";
import { PaymentMethod, type Schedule, type Seat, type Ticket } from "@/lib/types";
import { SeatMap } from "./SeatMap";
import { TicketFrame, printTicket } from "./TicketFrame";
import { ErrorList, Field, SelectField, Spinner, useToast } from "./ui";

interface Passenger { name: string; mobile: string; gender: string; age: string; nid: string }
const blank = (): Passenger => ({ name: "", mobile: "", gender: "", age: "", nid: "" });

export function BookingPanel({ scheduleId, date, staffMode = false }: { scheduleId: string; date: string; staffMode?: boolean }) {
  const { t, lang, money } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const session = useSession();
  const locale = lang === "bn" ? "bn-BD" : "en-BD";

  const schedule = useQuery({ queryKey: ["schedule", scheduleId], queryFn: () => api.get<Schedule>(`/schedules/${scheduleId}`) });

  const [selected, setSelected] = useState<string[]>([]);
  const [people, setPeople] = useState<Record<string, Passenger>>({});
  const [email, setEmail] = useState("");
  const [payment, setPayment] = useState<number>(staffMode ? PaymentMethod.Cash : PaymentMethod.MockCard);
  const [booked, setBooked] = useState<Ticket[]>([]);

  const live = useLiveSeats(scheduleId, date, (e) => {
    // Someone else took a seat this person was about to buy: drop it and say so.
    setSelected((cur) => {
      if (!cur.includes(e.seatId)) return cur;
      toast.show("error", t("seats.updated", { n: e.seatNumber }));
      return cur.filter((id) => id !== e.seatId);
    });
  });

  const seatById = useMemo(() => new Map(live.seats.map((s) => [s.seatId, s])), [live.seats]);
  const fare = schedule.data?.fareAmount ?? 0;

  const toggle = (seat: Seat) => {
    setBooked([]);
    setSelected((cur) => (cur.includes(seat.seatId) ? cur.filter((id) => id !== seat.seatId) : cur.length >= 10 ? cur : [...cur, seat.seatId]));
  };
  const setPerson = (id: string, patch: Partial<Passenger>) => setPeople((p) => ({ ...p, [id]: { ...(p[id] ?? blank()), ...patch } }));

  const book = useMutation({
    mutationFn: async () => {
      const items = selected.map((seatId) => {
        const p = people[seatId] ?? blank();
        return {
          seatId, passengerName: p.name.trim(), mobileNumber: p.mobile.trim(), fareAmount: fare, paymentMethod: payment,
          nidOrPassport: p.nid || undefined, gender: p.gender || undefined, age: p.age ? Number(p.age) : undefined,
          email: email || undefined,
        };
      });
      if (items.length === 1) return [await api.post<Ticket>("/booking/tickets", { scheduleId, travelDate: date, ...items[0] })];
      return api.post<Ticket[]>("/booking/tickets/batch", { scheduleId, travelDate: date, items });
    },
    onSuccess: (tickets) => {
      setBooked(tickets); setSelected([]); setPeople({});
      toast.show("ok", t("book.done"));
      qc.invalidateQueries({ queryKey: ["trips"] });
      qc.invalidateQueries({ queryKey: ["my-tickets"] });
      live.refetch();
    },
    onError: (e) => { if (e instanceof ApiError && e.status === 409) live.refetch(); },
  });

  if (schedule.isLoading || live.isLoading) return <Spinner />;
  if (schedule.error) return <ErrorList error={schedule.error} />;
  const s = schedule.data!;

  return (
    <div className="grid gap-8 lg:grid-cols-[minmax(0,26rem)_1fr]">
      <div>
        <h1 className="display text-3xl sm:text-4xl">{s.routeName}</h1>
        <p className="mt-1 text-ink-soft">
          {longDate(date, locale)} · {t("trips.departs")} {clock(s.departureTime, locale)} · {s.busNumber}
        </p>
        <p className="sr-only-live" aria-live="polite">{live.announcement}</p>
        <div className="mt-6">
          <SeatMap seats={live.seats} selected={new Set(selected)} onToggle={toggle} flash={live.flash} showPassengers={staffMode} />
          <p className="mt-3 text-center text-sm text-ink-soft">{t("seats.pick")}</p>
        </div>
      </div>

      <div className="space-y-6">
        {booked.length > 0 && (
          <section aria-labelledby="done" className="rounded-2xl border-2 border-padma bg-padma-soft p-5">
            <h2 id="done" className="display text-2xl text-padma">{t("book.done")}</h2>
            <div className="mt-4 space-y-5">
              {booked.map((tk) => (
                <div key={tk.id}>
                  <TicketFrame ticketId={tk.id} busId={s.busId} />
                  <div className="mt-2 flex gap-3">
                    <button className="btn btn-primary" onClick={() => printTicket(tk.id)}>{t("tickets.print")}</button>
                    {!staffMode && <Link className="btn btn-ghost" href="/tickets">{t("nav.tickets")}</Link>}
                  </div>
                </div>
              ))}
            </div>
          </section>
        )}

        {!session ? (
          <div className="rounded-2xl border border-line bg-paper p-6">
            <p className="mb-4">{t("book.selectFirst")}</p>
            <Link className="btn btn-primary" href={`/login?next=${encodeURIComponent(`/trips/${scheduleId}?date=${date}`)}`}>{t("nav.signIn")}</Link>
          </div>
        ) : (
          <form className="space-y-5 rounded-2xl border border-line bg-paper p-5 sm:p-6" onSubmit={(e) => { e.preventDefault(); book.mutate(); }}>
            <h2 className="display text-2xl">{t("book.passengers")}</h2>
            {selected.length === 0 && <p className="text-ink-soft">{t("book.selectFirst")}</p>}

            {selected.map((id) => {
              const seat = seatById.get(id);
              const p = people[id] ?? blank();
              return (
                <fieldset key={id} className="space-y-3 rounded-xl bg-mist p-4">
                  <legend className="display px-2 text-lg text-padma">{t("book.seatLine", { n: seat?.seatNumber ?? "" })}</legend>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Field label={t("book.name")} required value={p.name} onChange={(e) => setPerson(id, { name: e.target.value })} autoComplete="name" maxLength={150} />
                    <Field label={t("book.mobile")} required inputMode="tel" value={p.mobile} onChange={(e) => setPerson(id, { mobile: e.target.value })} autoComplete="tel" maxLength={20} />
                    <SelectField label={t("book.gender")} value={p.gender} onChange={(e) => setPerson(id, { gender: e.target.value })}>
                      <option value="" />
                      <option value="Male">{t("book.male")}</option>
                      <option value="Female">{t("book.female")}</option>
                      <option value="Other">{t("book.other")}</option>
                    </SelectField>
                    <Field label={t("book.age")} type="number" min={0} max={120} value={p.age} onChange={(e) => setPerson(id, { age: e.target.value })} />
                    <div className="sm:col-span-2"><Field label={t("book.nid")} value={p.nid} onChange={(e) => setPerson(id, { nid: e.target.value })} maxLength={30} /></div>
                  </div>
                </fieldset>
              );
            })}

            {selected.length > 0 && (
              <>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label={t("book.email")} type="email" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" />
                  <SelectField label={t("book.payment")} value={payment} onChange={(e) => setPayment(Number(e.target.value))}>
                    {(staffMode || isStaff(session)) && <option value={PaymentMethod.Cash}>{t("book.cash")}</option>}
                    <option value={PaymentMethod.MockCard}>{t("book.card")}</option>
                    <option value={PaymentMethod.MockMobileBanking}>{t("book.mobileBanking")}</option>
                  </SelectField>
                </div>
                <div className="flex items-center justify-between border-t-2 border-dashed border-line pt-4">
                  <span className="text-lg">{t("book.total")}</span>
                  <span className="display text-3xl text-padma">{money(fare * selected.length)}</span>
                </div>
                <ErrorList error={book.error} />
                <button className="btn btn-accent w-full text-lg" disabled={book.isPending}>
                  {book.isPending ? t("book.booking") : t("book.confirm", { n: selected.length })}
                </button>
              </>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
