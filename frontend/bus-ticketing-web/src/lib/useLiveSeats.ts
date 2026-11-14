"use client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";
import { useI18n } from "./i18n";
import { useHubEvent, useTripWatch } from "./realtime";
import { useSession } from "./session";
import type { Seat, SeatStatusChanged } from "./types";
import type { Flash } from "@/components/SeatMap";

/**
 * Seat availability for one trip that stays correct while the page is open: the first load comes from the
 * API, every later change arrives over SignalR and is merged into the cache. Seats someone else takes
 * flash, and an `onTakenByOther` callback lets the caller drop them from the current selection.
 */
export function useLiveSeats(scheduleId: string | undefined, date: string | undefined, onTakenByOther?: (s: SeatStatusChanged) => void) {
  const qc = useQueryClient();
  const session = useSession();
  const { t } = useI18n();
  const key = ["seats", scheduleId, date] as const;

  const query = useQuery({
    queryKey: key,
    enabled: !!scheduleId && !!date,
    queryFn: () => api.get<Seat[]>(`/booking/schedules/${scheduleId}/seats`, { travelDate: date }),
    // Safety net if the socket is down; live pushes keep it fresh otherwise.
    refetchInterval: 45_000,
  });

  useTripWatch(scheduleId, date, !!session);

  const [flash, setFlash] = useState<Flash>({});
  const [announcement, setAnnouncement] = useState("");
  const timers = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const onTaken = useRef(onTakenByOther);
  onTaken.current = onTakenByOther;

  useHubEvent("seatStatusChanged", (e) => {
    if (e.scheduleId !== scheduleId || e.travelDate !== date) return;
    qc.setQueryData<Seat[]>(key, (old) => old?.map((s) => (s.seatId === e.seatId ? { ...s, isSold: e.isSold } : s)));
    setFlash((f) => ({ ...f, [e.seatId]: e.isSold ? "sold" : "free" }));
    setAnnouncement(t(e.isSold ? "seats.updated" : "seats.freed", { n: e.seatNumber }));
    clearTimeout(timers.current.get(e.seatId));
    timers.current.set(e.seatId, setTimeout(() => setFlash((f) => { const { [e.seatId]: _drop, ...rest } = f; return rest; }), 1700));
    if (e.isSold) onTaken.current?.(e);
    // Keep the trip lists' "seats left" counters honest too.
    qc.invalidateQueries({ queryKey: ["trips"] });
  });

  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const refetch = useCallback(() => qc.invalidateQueries({ queryKey: key }), [qc, scheduleId, date]); // eslint-disable-line react-hooks/exhaustive-deps

  return { ...query, seats: query.data ?? [], flash, announcement, refetch };
}
