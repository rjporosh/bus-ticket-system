# Web app (Next.js)

`frontend/bus-ticketing-web` - Next.js 16 (App Router, Turbopack), React 19, TypeScript, Tailwind CSS 4,
TanStack Query, `@microsoft/signalr`. It replaces the two Angular apps: the customer portal lives at `/`, the staff
console under `/admin`. The Angular projects remain in the repo (the admin one can still be started with
`docker compose --profile legacy up`).

## Run

```bash
cd frontend/bus-ticketing-web
cp .env.example .env.local          # NEXT_PUBLIC_API_BASE_URL=http://localhost:5000/api/v1
npm install
npm run dev                         # http://localhost:4300
npm run build && npm start          # production
npm run typecheck && npm test
```

The API must allow the web origin (`Cors:AllowedOrigins`, already includes `http://localhost:4300`).
`NEXT_PUBLIC_API_BASE_URL` is inlined at build time; in Docker pass it as a build arg (`PUBLIC_API_URL`).

## Screens

| Route | Who | What |
|---|---|---|
| `/` | everyone | Search ticket, today's departures, live "just booked" stub |
| `/trips`, `/trips/[id]?date=` | everyone (booking needs sign-in) | Results, live seat map, booking |
| `/tickets` | signed in | My tickets, view/print/cancel, updates live |
| `/admin` | staff | Today's sales and seat occupancy (live) |
| `/admin/counter` | staff | Counter sale with passenger names on sold seats |
| `/admin/tickets` | staff | Search, print, cancel (live) |
| `/admin/buses`, `/admin/buses/[id]/ticket` | staff / admin | Fleet and the **ticket designer** |
| `/admin/catalog` | staff / admin | Stations, routes, schedules |

Users and roles management still lives in the Angular admin app.

## Structure

```
src/app/            routes (App Router)
src/components/     SeatMap, BookingPanel, TicketFrame, AuthGate, ui primitives
src/lib/api.ts      fetch client: bearer token, one refresh-and-retry on 401, ApiError lists *all* server messages
src/lib/realtime.tsx  one SignalR connection per tab, auto-reconnect, rejoins watched trips
src/lib/useLiveSeats.ts  API snapshot + SignalR merge into the TanStack cache
src/lib/messages.ts, i18n.tsx  English + Bangla (falls back to English per key)
src/lib/ticket-layout.ts  pure drag/position maths (unit tested)
```

## Add a language

Add a dictionary typed as `Messages` in `lib/messages.ts`, register it in `dictionaries` (`lib/i18n.tsx`) and add a
button in `SiteHeader`. The compiler lists every missing key.

## Notes

* Tokens are kept in `localStorage` (same as the Angular apps). For stricter XSS posture move to an httpOnly-cookie
  backend-for-frontend; the API client is the only place to change.
* Design tokens (palette, fonts, ticket shape) are in `src/app/globals.css`.
