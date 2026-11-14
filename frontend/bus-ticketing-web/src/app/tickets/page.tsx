"use client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { AuthGate } from "@/components/AuthGate";
import { TicketFrame, printTicket } from "@/components/TicketFrame";
import { Empty, ErrorList, Page, Spinner, useToast } from "@/components/ui";
import { api } from "@/lib/api";
import { longDate } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import { useHubEvent } from "@/lib/realtime";
import { TicketStatus, type Paged, type Ticket } from "@/lib/types";

function TicketCard({ ticket }: { ticket: Ticket }) {
  const { t, lang, money } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [cancelling, setCancelling] = useState(false);
  const [reason, setReason] = useState("");
  const cancelled = ticket.status === TicketStatus.Cancelled;

  const cancel = useMutation({
    mutationFn: () => api.post<Ticket>(`/booking/tickets/${ticket.id}/cancel`, { reason }),
    onSuccess: () => { toast.show("ok", t("tickets.cancelled")); setCancelling(false); qc.invalidateQueries({ queryKey: ["my-tickets"] }); },
  });

  return (
    <li className="rounded-2xl border border-line bg-paper p-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <p className="display text-2xl">{ticket.routeName}</p>
          <p className="text-ink-soft">{longDate(ticket.travelDate, lang === "bn" ? "bn-BD" : "en-BD")} · {ticket.busNumber} · {t("book.seatLine", { n: ticket.seatNumber })}</p>
          <p className="mt-1 text-sm text-ink-soft">{ticket.ticketNumber} · {ticket.passengerName}</p>
        </div>
        <div className="text-right">
          <p className="display text-2xl">{money(ticket.fareAmount)}</p>
          <p className={`mt-1 inline-block rounded-full px-3 py-0.5 text-sm font-semibold ${cancelled ? "bg-hibiscus-soft text-hibiscus" : "bg-padma-soft text-padma"}`}>
            {cancelled ? t("tickets.cancelled") : t("tickets.sold")}
          </p>
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn btn-ghost !min-h-10" onClick={() => setOpen((o) => !o)} aria-expanded={open}>{open ? t("common.close") : t("book.viewTicket")}</button>
        <button className="btn btn-ghost !min-h-10" onClick={() => printTicket(ticket.id)}>{t("tickets.print")}</button>
        {!cancelled && <button className="btn btn-ghost !min-h-10 !border-hibiscus !text-hibiscus" onClick={() => setCancelling(true)}>{t("tickets.cancel")}</button>}
      </div>
      {cancelling && (
        <form className="mt-4 space-y-3 rounded-xl bg-hibiscus-soft p-4" onSubmit={(e) => { e.preventDefault(); cancel.mutate(); }}>
          <label className="field"><span>{t("tickets.reason")}</span><input value={reason} onChange={(e) => setReason(e.target.value)} required maxLength={500} /></label>
          <ErrorList error={cancel.error} />
          <div className="flex gap-2">
            <button className="btn btn-danger !min-h-10" disabled={cancel.isPending}>{t("tickets.confirmCancel")}</button>
            <button type="button" className="btn btn-ghost !min-h-10" onClick={() => setCancelling(false)}>{t("tickets.keep")}</button>
          </div>
        </form>
      )}
      {open && <div className="mt-4"><TicketFrame ticketId={ticket.id} /></div>}
    </li>
  );
}

function MyTickets() {
  const { t } = useI18n();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["my-tickets"], queryFn: () => api.get<Paged<Ticket>>("/booking/my-tickets", { pageSize: 50 }) });

  // A booking or cancellation made on another device shows up here without a refresh.
  useHubEvent("ticketSold", () => qc.invalidateQueries({ queryKey: ["my-tickets"] }));
  useHubEvent("ticketCancelled", () => qc.invalidateQueries({ queryKey: ["my-tickets"] }));

  return (
    <Page>
      <h1 className="display mb-6 text-4xl">{t("tickets.title")}</h1>
      {q.isLoading ? <Spinner /> : q.error ? <ErrorList error={q.error} /> : q.data!.items.length === 0 ? <Empty>{t("tickets.empty")}</Empty> : (
        <ul className="space-y-4">{q.data!.items.map((tk) => <TicketCard key={tk.id} ticket={tk} />)}</ul>
      )}
    </Page>
  );
}

export default function TicketsPage() { return <AuthGate><MyTickets /></AuthGate>; }
