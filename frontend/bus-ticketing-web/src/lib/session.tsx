"use client";
import { useSyncExternalStore } from "react";
import { readSession, type Session } from "./api";

// useSyncExternalStore needs a referentially stable snapshot, so cache by raw string.
let lastRaw: string | null | undefined;
let lastParsed: Session | null = null;

function snapshot(): Session | null {
  const raw = typeof window === "undefined" ? null : localStorage.getItem("bt.session");
  if (raw !== lastRaw) { lastRaw = raw; lastParsed = readSession(); }
  return lastParsed;
}
function subscribe(cb: () => void) {
  window.addEventListener("bt-session", cb);
  window.addEventListener("storage", cb);
  return () => { window.removeEventListener("bt-session", cb); window.removeEventListener("storage", cb); };
}

export function useSession(): Session | null {
  return useSyncExternalStore(subscribe, snapshot, () => null);
}

export const isStaff = (s: Session | null) => s?.user.role === "Admin" || s?.user.role === "BoothStaff";
export const isAdmin = (s: Session | null) => s?.user.role === "Admin";
