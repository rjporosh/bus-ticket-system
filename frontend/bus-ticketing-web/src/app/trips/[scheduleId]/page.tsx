"use client";
import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { BookingPanel } from "@/components/BookingPanel";
import { Page, Spinner } from "@/components/ui";
import { todayIso } from "@/lib/format";

function Inner() {
  const { scheduleId } = useParams<{ scheduleId: string }>();
  const date = useSearchParams().get("date") ?? todayIso();
  return <Page wide><BookingPanel scheduleId={scheduleId} date={date} /></Page>;
}

export default function TripPage() {
  return <Suspense fallback={<Spinner />}><Inner /></Suspense>;
}
