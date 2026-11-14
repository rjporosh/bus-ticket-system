# Real-time updates (SignalR)

Hub: `/hubs/tickets`. One connection per browser tab, JWT supplied as `access_token` (accepted **only** on `/hubs`).

## Events (server -> client)

| Event | Payload | Sent to |
|---|---|---|
| `seatStatusChanged` | `{ scheduleId, travelDate, seatId, seatNumber, isSold, at }` - no passenger data | everyone who called `JoinTrip` for that trip |
| `ticketSold` | full ticket | staff (`Admin`, `BoothStaff`) and the account that sold it |
| `ticketCancelled` | full ticket | staff and the selling account |
| `ticketTemplateChanged` | `{ busId, revision, hasTemplate }` | all signed-in clients |

## Client -> server

`JoinTrip(scheduleId, travelDate)` / `LeaveTrip(scheduleId, travelDate)`. Groups: `staff`, `seller:{username}`, `trip:{id}:{date}`.

## Guarantees

* Events are sent only after the database commit; a failed push is logged and never fails the sale.
* A rejected double-booking produces **no** event.
* The web app falls back to polling (`refetchInterval`) if the socket is down, and re-joins trips after reconnect.

## Scaling out

With more than one API instance, add a backplane so an event raised on instance A reaches clients on B
(`AddSignalR().AddStackExchangeRedis(...)`). Not needed for a single instance.

## Tests

`tests/BusTicketing.IntegrationTests/RealtimeTicketTests.cs` connects real hub clients and asserts the above
(including that customers never receive passenger data).
