"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef } from "react";
import { api } from "@/lib/api";
import { useI18n } from "@/lib/i18n";
import { useHubEvent } from "@/lib/realtime";
import { Spinner } from "./ui";

/**
 * Shows the server-rendered ticket (the bus's own design with the real booking data on it). It reloads
 * by itself when the ticket is cancelled or its bus gets a new design on another machine.
 */
export function TicketFrame({ ticketId, busId, className = "" }: { ticketId: string; busId?: string; className?: string }) {
  const { t } = useI18n();
  const qc = useQueryClient();
  const key = ["ticket-html", ticketId];
  const ref = useRef<HTMLIFrameElement>(null);

  const { data, isLoading } = useQuery({ queryKey: key, queryFn: () => api.text(`/booking/tickets/${ticketId}/print`, { autoPrint: false }), staleTime: 60_000 });

  useHubEvent("ticketCancelled", (tk) => { if (tk.id === ticketId) qc.invalidateQueries({ queryKey: key }); });
  useHubEvent("ticketTemplateChanged", (e) => { if (!busId || e.busId === busId) qc.invalidateQueries({ queryKey: key }); });

  useEffect(() => {
    const f = ref.current;
    if (!f || !data) return;
    const fit = () => { try { const h = f.contentDocument?.documentElement.scrollHeight; if (h) f.style.height = `${h + 8}px`; } catch { /* sandboxed */ } };
    f.addEventListener("load", fit);
    return () => f.removeEventListener("load", fit);
  }, [data]);

  if (isLoading) return <Spinner />;
  return (
    <iframe
      ref={ref}
      title={t("tickets.title")}
      srcDoc={data}
      // allow-same-origin only so the parent can size the frame; scripts stay disabled.
      sandbox="allow-same-origin allow-modals"
      className={`w-full rounded-xl border border-line bg-white ${className}`}
      style={{ minHeight: 420 }}
    />
  );
}

export async function printTicket(ticketId: string) {
  const html = await api.text(`/booking/tickets/${ticketId}/print`, { autoPrint: true });
  const win = window.open("", "_blank");
  if (!win) return;
  win.document.open(); win.document.write(html); win.document.close();
}
