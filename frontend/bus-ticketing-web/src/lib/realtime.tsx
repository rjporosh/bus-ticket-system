"use client";
import { HubConnection, HubConnectionBuilder, HubConnectionState, LogLevel } from "@microsoft/signalr";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { HUB_URL } from "./config";
import { readSession } from "./api";
import { useSession } from "./session";
import type { SeatStatusChanged, Ticket, TicketTemplateChanged } from "./types";

export type Connection = "live" | "reconnecting" | "offline";

type Handlers = {
  seatStatusChanged: (e: SeatStatusChanged) => void;
  ticketSold: (t: Ticket) => void;
  ticketCancelled: (t: Ticket) => void;
  ticketTemplateChanged: (e: TicketTemplateChanged) => void;
};

interface Realtime {
  state: Connection;
  on: <K extends keyof Handlers>(event: K, handler: Handlers[K]) => () => void;
  joinTrip: (scheduleId: string, date: string) => () => void;
}

const Ctx = createContext<Realtime | null>(null);

/**
 * One SignalR connection per browser tab, shared by every screen. Reconnects with backoff, re-joins
 * the trips being watched after a reconnect, and always reads the freshest access token.
 */
export function RealtimeProvider({ children }: { children: ReactNode }) {
  const session = useSession();
  const token = session?.accessToken;
  const [state, setState] = useState<Connection>("offline");
  const connRef = useRef<HubConnection | null>(null);
  const listeners = useRef(new Map<string, Set<(p: never) => void>>());
  const trips = useRef(new Map<string, number>());

  useEffect(() => {
    if (!token) { setState("offline"); return; }

    const conn = new HubConnectionBuilder()
      .withUrl(HUB_URL, { accessTokenFactory: () => readSession()?.accessToken ?? "" })
      .withAutomaticReconnect([0, 1000, 3000, 7000, 15000, 30000])
      .configureLogging(LogLevel.Warning)
      .build();
    connRef.current = conn;

    (["seatStatusChanged", "ticketSold", "ticketCancelled", "ticketTemplateChanged"] as const).forEach((name) =>
      conn.on(name, (payload) => listeners.current.get(name)?.forEach((fn) => (fn as (p: unknown) => void)(payload))),
    );

    const rejoin = () => trips.current.forEach((_, key) => { const [id, date] = key.split("|"); conn.invoke("JoinTrip", id, date).catch(() => undefined); });
    conn.onreconnecting(() => setState("reconnecting"));
    conn.onreconnected(() => { setState("live"); rejoin(); });
    conn.onclose(() => setState("offline"));

    let cancelled = false;
    conn.start().then(() => { if (!cancelled) { setState("live"); rejoin(); } }).catch(() => !cancelled && setState("offline"));

    return () => { cancelled = true; connRef.current = null; void conn.stop(); };
  }, [token]);

  const api = useRef<Realtime>({
    state,
    on: (event, handler) => {
      const set = listeners.current.get(event) ?? new Set();
      set.add(handler as (p: never) => void);
      listeners.current.set(event, set);
      return () => { set.delete(handler as (p: never) => void); };
    },
    joinTrip: (scheduleId, date) => {
      const key = `${scheduleId}|${date}`;
      trips.current.set(key, (trips.current.get(key) ?? 0) + 1);
      const c = connRef.current;
      if (c?.state === HubConnectionState.Connected) c.invoke("JoinTrip", scheduleId, date).catch(() => undefined);
      return () => {
        const left = (trips.current.get(key) ?? 1) - 1;
        if (left <= 0) {
          trips.current.delete(key);
          const cc = connRef.current;
          if (cc?.state === HubConnectionState.Connected) cc.invoke("LeaveTrip", scheduleId, date).catch(() => undefined);
        } else trips.current.set(key, left);
      };
    },
  });
  api.current.state = state;

  return <Ctx.Provider value={{ ...api.current, state }}>{children}</Ctx.Provider>;
}

export function useRealtime() {
  const v = useContext(Ctx);
  if (!v) throw new Error("useRealtime must be used inside <RealtimeProvider>");
  return v;
}

/** Subscribe to one hub event for the life of the component. */
export function useHubEvent<K extends keyof Handlers>(event: K, handler: Handlers[K]) {
  const { on } = useRealtime();
  const ref = useRef(handler);
  ref.current = handler;
  useEffect(() => on(event, ((p: never) => (ref.current as (x: never) => void)(p)) as Handlers[K]), [on, event]);
}

/** Watch one trip's seat map for as long as the component is mounted. */
export function useTripWatch(scheduleId: string | undefined, date: string | undefined, enabled: boolean) {
  const { joinTrip, state } = useRealtime();
  useEffect(() => (scheduleId && date && enabled ? joinTrip(scheduleId, date) : undefined), [scheduleId, date, enabled, joinTrip, state === "live"]);
}
