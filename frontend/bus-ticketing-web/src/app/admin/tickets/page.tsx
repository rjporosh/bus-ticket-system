"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { printTicket } from "@/components/TicketFrame";
import { Empty, ErrorList, Field, Page, SelectField, Spinner, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useHubEvent } from "@/lib/realtime";
import { isAdmin, useSession } from "@/lib/session";
import { TicketStatus, type Paged, type Ticket } from "@/lib/types";

export default function AdminTickets() {
  const { t, money } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const session = useSession();
  const [text, setText] = useState("");
  const [by, setBy] = useState("0");
  const [date, setDate] = useState("");
  const [status, setStatus] = useState("");
  const [cancelId, setCancelId] = useState<string | null>(null);
  const [reason, setReason] = useState("");

  const q = useQuery({
    queryKey: ["admin-tickets", text, by, date, status],
    queryFn: () => api.get<Paged<Ticket>>("/booking/tickets", { searchBy: text ? by : undefined, searchText: text, travelDate: date, status, pageSize: 50 }),
  });
  // A sale or cancellation on any other counter appears here instantly.
  useHubEvent("ticketSold", () => qc.invalidateQueries({ queryKey: ["admin-tickets"] }));
  useHubEvent("ticketCancelled", () => qc.invalidateQueries({ queryKey: ["admin-tickets"] }));

  const cancel = useMutation({
    mutationFn: () => api.post<Ticket>(`/booking/tickets/${cancelId}/cancel`, { reason }),
    onSuccess: () => { toast.show("ok", t("tickets.cancelled")); setCancelId(null); setReason(""); },
  });

  return (
    <Page wide>
      <h1 className="display mb-6 text-4xl">{t("admin.tickets")}</h1>
      <form className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_12rem_12rem_12rem]" onSubmit={(e) => e.preventDefault()}>
        <Field label={t("admin.search")} value={text} onChange={(e) => setText(e.target.value)} />
        <SelectField label=" " value={by} onChange={(e) => setBy(e.target.value)}><option value="0">#</option><option value="1">{t("book.mobile")}</option></SelectField>
        <Field label={t("home.date")} type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        <SelectField label={t("admin.status")} value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">{t("admin.all")}</option><option value={TicketStatus.Sold}>{t("tickets.sold")}</option><option value={TicketStatus.Cancelled}>{t("tickets.cancelled")}</option>
        </SelectField>
      </form>

      {q.isLoading ? <Spinner /> : q.error ? <ErrorList error={q.error} /> : q.data!.items.length === 0 ? <Empty>{t("common.noResults")}</Empty> : (
        <div className="overflow-x-auto rounded-2xl border border-line bg-paper">
          <table className="w-full min-w-[44rem] text-left">
            <thead className="border-b border-line bg-mist-deep"><tr>{["#", t("book.name"), t("nav.trips"), t("book.seatLine", { n: "" }), t("book.total"), t("admin.status"), ""].map((h, i) => <th key={i} className="px-4 py-3 font-semibold">{h}</th>)}</tr></thead>
            <tbody>
              {q.data!.items.map((tk) => (
                <tr key={tk.id} className="border-b border-line last:border-0">
                  <td className="px-4 py-3 font-medium">{tk.ticketNumber}</td>
                  <td className="px-4 py-3">{tk.passengerName}<span className="block text-sm text-ink-soft">{tk.mobileNumber}</span></td>
                  <td className="px-4 py-3">{tk.routeName}<span className="block text-sm text-ink-soft">{tk.travelDate} · {tk.busNumber}</span></td>
                  <td className="px-4 py-3">{tk.seatNumber}</td>
                  <td className="px-4 py-3">{money(tk.fareAmount)}</td>
                  <td className="px-4 py-3"><span className={`rounded-full px-3 py-0.5 text-sm font-semibold ${tk.status === TicketStatus.Sold ? "bg-padma-soft text-padma" : "bg-hibiscus-soft text-hibiscus"}`}>{tk.status === TicketStatus.Sold ? t("tickets.sold") : t("tickets.cancelled")}</span></td>
                  <td className="space-x-2 whitespace-nowrap px-4 py-3 text-right">
                    <button className="btn btn-ghost !min-h-9 !px-3 !py-0" onClick={() => printTicket(tk.id)}>{t("tickets.print")}</button>
                    {tk.status === TicketStatus.Sold && (isAdmin(session) || session) && <button className="btn btn-ghost !min-h-9 !border-hibiscus !px-3 !py-0 !text-hibiscus" onClick={() => setCancelId(tk.id)}>{t("tickets.cancel")}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {cancelId && (
        <div role="dialog" aria-modal="true" aria-label={t("tickets.cancel")} className="fixed inset-0 z-40 grid place-items-center bg-ink/50 p-4">
          <form className="w-full max-w-md space-y-4 rounded-2xl bg-paper p-6" onSubmit={(e) => { e.preventDefault(); cancel.mutate(); }}>
            <h2 className="display text-2xl">{t("tickets.cancel")}</h2>
            <Field label={t("tickets.reason")} value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={500} autoFocus />
            <ErrorList error={cancel.error} />
            <div className="flex gap-2">
              <button className="btn btn-danger" disabled={cancel.isPending}>{t("tickets.confirmCancel")}</button>
              <button type="button" className="btn btn-ghost" onClick={() => setCancelId(null)}>{t("tickets.keep")}</button>
            </div>
          </form>
        </div>
      )}
    </Page>
  );
}
