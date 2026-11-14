import type { FieldKey, FieldPlacement } from "./types";

export const FIELD_SAMPLES: Record<FieldKey, string> = {
  ticketNumber: "TKT-20261201-0001",
  passengerName: "Rahim Uddin",
  mobileNumber: "01712 345678",
  route: "Dhaka - Sylhet",
  bus: "Bus-1",
  seat: "B4",
  travelDate: "2026-12-01",
  departure: "09:15",
  fare: "৳1,200.00",
  status: "Sold",
  qr: "QR",
};

export const FIELD_ORDER = Object.keys(FIELD_SAMPLES) as FieldKey[];

export const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));
const round1 = (n: number) => Math.round(n * 10) / 10;

/** Converts a pointer position over the design image into the percentage coordinates the server stores. */
export function pointerToPercent(clientX: number, clientY: number, rect: { left: number; top: number; width: number; height: number }, grab = { x: 0, y: 0 }) {
  if (rect.width <= 0 || rect.height <= 0) return { x: 0, y: 0 };
  return {
    x: round1(clamp(((clientX - grab.x - rect.left) / rect.width) * 100, 0, 100)),
    y: round1(clamp(((clientY - grab.y - rect.top) / rect.height) * 100, 0, 100)),
  };
}

export function move(fields: FieldPlacement[], key: FieldKey, x: number, y: number): FieldPlacement[] {
  return fields.map((f) => (f.key === key ? { ...f, x, y } : f));
}

export function patch(fields: FieldPlacement[], key: FieldKey, change: Partial<FieldPlacement>): FieldPlacement[] {
  return fields.map((f) => (f.key === key ? { ...f, ...change } : f));
}

/** Fills in any field the stored layout leaves out so every field can still be placed or switched on. */
export function withAllFields(fields: FieldPlacement[]): FieldPlacement[] {
  const have = new Map(fields.map((f) => [f.key, f]));
  return FIELD_ORDER.map((key, i) => have.get(key) ?? { key, x: 6, y: 8 + i * 7, fontSize: key === "qr" ? 14 : 2.4, color: "#111111", bold: false, visible: false });
}
