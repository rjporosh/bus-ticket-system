"use client";
import { useMemo } from "react";
import { useI18n } from "@/lib/i18n";
import type { Seat } from "@/lib/types";

export type Flash = Record<string, "sold" | "free">;

interface Props {
  seats: Seat[];
  selected: ReadonlySet<string>;
  onToggle: (seat: Seat) => void;
  flash?: Flash;
  /** Staff can see who holds a sold seat. */
  showPassengers?: boolean;
}

/** Top-down bus: driver at the front, aisle down the middle, seats flip when someone else books them. */
export function SeatMap({ seats, selected, onToggle, flash = {}, showPassengers }: Props) {
  const { t } = useI18n();

  const { cells, cols, aisleAfter } = useMemo(() => {
    const usable = seats.map((s, i) => ({
      s,
      row: s.visualRow ?? s.rowLabel.charCodeAt(0) - 64,
      col: s.visualCol ?? s.columnNumber,
      i,
    }));
    const maxCol = Math.max(1, ...usable.map((u) => u.col));
    return { cells: usable.sort((a, b) => a.row - b.row || a.col - b.col), cols: maxCol, aisleAfter: Math.floor(maxCol / 2) };
  }, [seats]);

  const rows = useMemo(() => {
    const map = new Map<number, typeof cells>();
    cells.forEach((c) => map.set(c.row, [...(map.get(c.row) ?? []), c]));
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [cells]);

  return (
    <div className="bus-shell mx-auto w-full max-w-md">
      <div className="mb-4 flex items-center justify-between border-b-2 border-dashed border-line pb-3 text-sm text-ink-soft">
        <span>{t("seats.front")}</span>
        <span className="flex items-center gap-2" aria-label={t("seats.driver")}>
          {t("seats.driver")}
          <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="10" fill="none" stroke="#0b4f47" strokeWidth="3" /><circle cx="13" cy="13" r="2.5" fill="#0b4f47" /><path d="M13 3v8M4 16l7-3M22 16l-7-3" stroke="#0b4f47" strokeWidth="2.5" /></svg>
        </span>
      </div>

      <div className="space-y-3">
        {rows.map(([row, items]) => (
          <div key={row} className="grid items-end gap-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {Array.from({ length: cols }, (_, ci) => {
              const cell = items.find((c) => c.col === ci + 1);
              const aisle = ci + 1 === aisleAfter && cols > 2 ? "mr-3" : "";
              if (!cell) return <span key={ci} className={aisle} />;
              const { s } = cell;
              if (s.isDriver) return <span key={ci} className={aisle} />;

              const mine = selected.has(s.seatId);
              const state = !s.isInService ? "off" : s.isSold ? "sold" : mine ? "mine" : "free";
              const who = showPassengers && s.isSold && s.passengerName ? ` — ${s.passengerName}` : "";
              return (
                <button
                  key={s.seatId}
                  type="button"
                  className={`seat ${aisle}`}
                  data-state={state}
                  data-flash={flash[s.seatId]}
                  disabled={state === "off" || state === "sold"}
                  aria-pressed={mine}
                  aria-label={`${t("book.seatLine", { n: s.seatNumber })}: ${t(state === "free" ? "seats.available" : state === "mine" ? "seats.yours" : state === "sold" ? "seats.sold" : "seats.unavailable")}${who}`}
                  title={who ? s.passengerName ?? undefined : undefined}
                  onClick={() => onToggle(s)}
                >
                  {s.seatNumber}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-1 text-sm text-ink-soft">
        {([["free", "seats.available"], ["mine", "seats.yours"], ["sold", "seats.sold"], ["off", "seats.unavailable"]] as const).map(([k, label]) => (
          <li key={k} className="flex items-center gap-1.5">
            <span className="seat !min-w-0 !w-4 !cursor-default" data-state={k} aria-hidden="true" style={{ aspectRatio: "1", borderRadius: 4 }} />
            {t(label)}
          </li>
        ))}
      </ul>
    </div>
  );
}
