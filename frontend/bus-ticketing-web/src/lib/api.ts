import { API_BASE } from "./config";
import type { AuthResponse } from "./types";

const STORE_KEY = "bt.session";

export interface Session { accessToken: string; refreshToken: string; user: AuthResponse["user"] }

export class ApiError extends Error {
  constructor(public status: number, message: string, public fieldErrors: Record<string, string[]> = {}) {
    super(message);
  }
  /** Every message the server returned, flattened, so the UI can show all problems at once. */
  get all(): string[] {
    const flat = Object.values(this.fieldErrors).flat();
    return flat.length ? flat : [this.message];
  }
}

export function readSession(): Session | null {
  if (typeof window === "undefined") return null;
  try { return JSON.parse(localStorage.getItem(STORE_KEY) ?? "null"); } catch { return null; }
}
export function writeSession(s: Session | null) {
  if (typeof window === "undefined") return;
  try { s ? localStorage.setItem(STORE_KEY, JSON.stringify(s)) : localStorage.removeItem(STORE_KEY); } catch { /* storage unavailable */ }
  window.dispatchEvent(new Event("bt-session"));
}

let refreshing: Promise<Session | null> | null = null;

async function refresh(): Promise<Session | null> {
  const current = readSession();
  if (!current) return null;
  refreshing ??= (async () => {
    try {
      const res = await fetch(`${API_BASE}/auth/refresh`, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ refreshToken: current.refreshToken }),
      });
      if (!res.ok) { writeSession(null); return null; }
      const body: AuthResponse = await res.json();
      const next = { accessToken: body.accessToken, refreshToken: body.refreshToken, user: body.user };
      writeSession(next);
      return next;
    } finally { setTimeout(() => (refreshing = null), 0); }
  })();
  return refreshing;
}

type Query = Record<string, string | number | boolean | undefined | null>;

function url(path: string, query?: Query) {
  const u = new URL(`${API_BASE}${path}`);
  Object.entries(query ?? {}).forEach(([k, v]) => v !== undefined && v !== null && v !== "" && u.searchParams.set(k, String(v)));
  return u.toString();
}

async function toError(res: Response): Promise<ApiError> {
  let body: { title?: string; detail?: string; errors?: Record<string, string[]> } = {};
  try { body = await res.json(); } catch { /* non-JSON error */ }
  const message = body.detail ?? body.title ?? (res.status === 429 ? "Too many attempts. Wait a minute and try again." : `Request failed (${res.status})`);
  return new ApiError(res.status, message, body.errors ?? {});
}

async function send(method: string, path: string, opts: { query?: Query; body?: unknown; form?: FormData; raw?: boolean } = {}, retry = true): Promise<Response> {
  const session = readSession();
  const headers: Record<string, string> = {};
  if (session) headers.Authorization = `Bearer ${session.accessToken}`;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";

  const res = await fetch(url(path, opts.query), {
    method, headers,
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
  });

  if (res.status === 401 && retry && session) {
    const next = await refresh();
    if (next) return send(method, path, opts, false);
  }
  if (!res.ok) throw await toError(res);
  return res;
}

async function json<T>(method: string, path: string, opts?: Parameters<typeof send>[2]): Promise<T> {
  const res = await send(method, path, opts);
  return res.status === 204 ? (undefined as T) : res.json();
}

export const api = {
  get: <T>(path: string, query?: Query) => json<T>("GET", path, { query }),
  post: <T>(path: string, body?: unknown) => json<T>("POST", path, { body: body ?? {} }),
  put: <T>(path: string, body?: unknown) => json<T>("PUT", path, { body }),
  patch: <T>(path: string, body?: unknown) => json<T>("PATCH", path, { body }),
  del: (path: string) => json<void>("DELETE", path),
  upload: <T>(path: string, form: FormData) => json<T>("PUT", path, { form }),
  text: async (path: string, query?: Query) => (await send("GET", path, { query })).text(),
  blob: async (path: string) => (await send("GET", path)).blob(),
};

export async function login(username: string, password: string): Promise<Session> {
  const res = await fetch(`${API_BASE}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ username, password }) });
  if (!res.ok) throw await toError(res);
  const body: AuthResponse = await res.json();
  const s = { accessToken: body.accessToken, refreshToken: body.refreshToken, user: body.user };
  writeSession(s);
  return s;
}

export async function register(input: { username: string; email: string; password: string; fullName: string; phoneNumber?: string }): Promise<Session> {
  const res = await fetch(`${API_BASE}/auth/register`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(input) });
  if (!res.ok) throw await toError(res);
  const body: AuthResponse = await res.json();
  const s = { accessToken: body.accessToken, refreshToken: body.refreshToken, user: body.user };
  writeSession(s);
  return s;
}

export async function logout() {
  const s = readSession();
  writeSession(null);
  if (s) { try { await fetch(`${API_BASE}/auth/logout`, { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${s.accessToken}` }, body: JSON.stringify({ refreshToken: s.refreshToken }) }); } catch { /* best effort */ } }
}
