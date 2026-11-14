/** Browser-visible API base, e.g. http://localhost:5000/api/v1 */
export const API_BASE = (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:5000/api/v1").replace(/\/$/, "");

/** SignalR hubs live beside /api, not under a version segment. */
export const HUB_URL = `${API_BASE.replace(/\/api\/v\d+$/, "")}/hubs/tickets`;
