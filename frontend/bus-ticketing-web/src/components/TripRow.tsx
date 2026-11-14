"use client";
import Link from "next/link";
import { clock } from "@/lib/format";
import { useI18n } from "@/lib/i18n";
import type { Trip } from "@/lib/types";

export function TripRow({ trip, date }: { trip: Trip; date: string }) {
  const { t, money, num, lang } = useI18n();
  const locale = lang === "bn" ? "bn-BD" : "en-BD";
  const low = trip.availableSeats > 0 && trip.availableSeats <= 6;
  return (
    <li>
      <Link href={`/trips/${trip.scheduleId}?date=${date}`}
        className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 rounded-2xl border border-line bg-paper px-5 py-4 transition hover:-translate-y-0.5 hover:border-padma hover:shadow-md sm:grid-cols-[8rem_1fr_auto_auto]">
        <span className="display text-2xl text-padma">{clock(trip.departureTime, locale)}</span>
        <span className="col-span-2 row-start-2 sm:col-span-1 sm:row-start-auto">
          <span className="block font-semibold">{trip.routeName}</span>
          <span className="text-ink-soft">{trip.busNumber} · {t("trips.arrives")} {clock(trip.arrivalTime, locale)}</span>
        </span>
        <span className={`text-right font-medium ${trip.availableSeats === 0 ? "text-hibiscus" : low ? "text-marigold-deep" : "text-ink-soft"}`}>
          {trip.availableSeats === 0 ? t("home.soldOut") : t("home.seatsLeft", { n: num(trip.availableSeats) })}
        </span>
        <span className="display text-right text-xl">{money(trip.fareAmount)}</span>
      </Link>
    </li>
  );
}
