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

/** Top-down bus: the driver is at the front-right, with the aisle represented by empty grid columns. */
export function SeatMap({ seats, selected, onToggle, flash = {}, showPassengers }: Props) {
  const { t } = useI18n();

  const { cells, cols } = useMemo(() => {
    const mapped = seats.map((s) => ({
      s,
      row: s.visualRow ?? s.rowLabel.charCodeAt(0) - 64,
      col: s.visualCol ?? s.columnNumber,
    }));
    return {
      cells: mapped.sort((a, b) => a.row - b.row || a.col - b.col),
      cols: Math.max(1, ...mapped.map((cell) => cell.col)),
    };
  }, [seats]);

  const rows = useMemo(() => {
    const map = new Map<number, typeof cells>();
    cells.forEach((cell) => map.set(cell.row, [...(map.get(cell.row) ?? []), cell]));
    return [...map.entries()].sort((a, b) => a[0] - b[0]);
  }, [cells]);

  return (
    <div className="bus-shell mx-auto w-full max-w-md">
      <div className="mb-3 border-b-2 border-dashed border-line pb-3 text-sm text-ink-soft">
        <span>{t("seats.front")}</span>
      </div>

      <div className="space-y-3">
        {rows.map(([row, items]) => (
          <div key={row} className="bus-seat-row grid items-end gap-x-1.5 gap-y-2" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
            {Array.from({ length: cols }, (_, ci) => {
              const cell = items.find((item) => item.col === ci + 1);
              if (!cell) return <span key={ci} aria-hidden="true" className="bus-aisle-cell" />;
              const { s } = cell;
              if (s.isDriver) {
                return (
                  <div key={s.seatId} className="driver-seat" aria-label={t("seats.driver")} title={t("seats.driver")}>
                    <svg viewBox="0 0 40 48" aria-hidden="true">
                      <path d="M8 5h24a4 4 0 0 1 4 4v13H4V9a4 4 0 0 1 4-4Z" className="driver-seat-back" />
                      <path d="M5 23h30a4 4 0 0 1 4 4v13a4 4 0 0 1-4 4H5a4 4 0 0 1-4-4V27a4 4 0 0 1 4-4Z" className="driver-seat-cushion" />
                      <circle cx="20" cy="34" r="5" className="driver-wheel" />
                    </svg>
                    <span>{t("seats.driver")}</span>
                  </div>
                );
              }

              const mine = selected.has(s.seatId);
              const state = !s.isInService ? "off" : s.isSold ? "sold" : mine ? "mine" : "free";
              const who = showPassengers && s.isSold && s.passengerName ? ` — ${s.passengerName}` : "";
              return (
                <button
                  key={s.seatId}
                  type="button"
                  className="seat"
                  data-state={state}
                  data-flash={flash[s.seatId]}
                  disabled={state === "off" || state === "sold"}
                  aria-pressed={mine}
                  aria-label={`${t("book.seatLine", { n: s.seatNumber })}: ${t(state === "free" ? "seats.available" : state === "mine" ? "seats.yours" : state === "sold" ? "seats.sold" : "seats.unavailable")}${who}`}
                  title={who ? s.passengerName ?? undefined : undefined}
                  onClick={() => onToggle(s)}
                >
                  <span className="seat-number">{s.seatNumber}</span>
                </button>
              );
            })}
          </div>
        ))}
      </div>

      <ul className="mt-5 flex flex-wrap justify-center gap-x-4 gap-y-2 text-sm text-ink-soft">
        {([["free", "seats.available"], ["mine", "seats.yours"], ["sold", "seats.sold"], ["off", "seats.unavailable"]] as const).map(([key, label]) => (
          <li key={key} className="flex items-center gap-1.5">
            <span className="seat-legend" data-state={key} aria-hidden="true" />
            {t(label)}
          </li>
        ))}
      </ul>
    </div>
  );
}
