# Bus ticket designs

Every bus can have its own ticket design. An admin uploads a demo ticket photo or a scan; from then on every
ticket sold for that bus is drawn onto that design with the real booking data. A bus without a design uses the
system-generated ticket.

## How it works

1. `PUT /api/v1/buses/{id}/ticket-template` (Admin, multipart) stores the image in `BusTicketTemplates`
   (one row per bus, `bytea`/`varbinary`, max 5 MB, PNG/JPEG/WebP, checked by file signature - not just by the
   declared type).
2. Field placements are stored as percentages of the image, so a re-scan at a different resolution still lines up.
3. `GET /api/v1/booking/tickets/{id}/print` loads the bus's template and renders it server-side. The same HTML is
   used for the on-screen ticket, the print dialog and previews (`?autoPrint=false` skips the print dialog).
4. Changing, repositioning or removing a design broadcasts `ticketTemplateChanged`, so open ticket screens re-render
   immediately (see [REALTIME.md](REALTIME.md)).

PDF scans are not accepted by the current implementation: convert the first page to PNG or JPEG.

> **Current limitation (2026-12-04):** this is an image-backed HTML/print workflow, not a PDF-template/PDF-output workflow. The API accepts PNG/JPEG/WebP only, the stored template row is mutable, and `/booking/tickets/{id}/print` returns HTML. It does not yet create or store an immutable PDF per sold ticket. Do not describe PDF upload or generated PDF download as implemented until the follow-up work below is complete.

## RealBus rear aisle seats

`RealBusConfig.RearAisleSeats` supports `0`, `1`, or `2`. When non-zero, those are actual `Seat` entities inserted into the existing final passenger row between that row's left and right seat groups. They are not a new row and do not create seats in earlier rows. The backend layout and availability DTO coordinate mapping place these seats inside the final-row aisle gap; the effective gap width expands to fit the configured count. The Angular Admin bus create/edit form exposes this setting. Editing an existing RealBus adds the required final-row seat records and updates the stored layout config; reducing the final-row seat count is rejected to avoid removing seats referenced by ticket history. Driver positions are visual-only, labelled `DRIVER`, excluded from `Bus.TotalSeats`, and rejected by ticket-sale handlers.

## Endpoints

| Method | Path | Who | Purpose |
|---|---|---|---|
| GET | `/buses/{id}/ticket-template` | any signed-in user | Settings and field layout (defaults if none) |
| GET | `/buses/{id}/ticket-template/image` | any signed-in user | The image; `ETag` is the revision |
| GET | `/buses/{id}/ticket-template/preview` | any signed-in user | HTML preview with sample data |
| PUT | `/buses/{id}/ticket-template` | Admin | Upload/replace. Form fields: `file`, optional `layout` (JSON) |
| PUT | `/buses/{id}/ticket-template/layout` | Admin | Reposition fields. Body: `{ "fields": [...] }` |
| DELETE | `/buses/{id}/ticket-template` | Admin | Back to the system ticket |

## Field layout

```json
[{ "key": "passengerName", "x": 12.5, "y": 40, "fontSize": 2.4, "color": "#111111", "bold": true, "visible": true }]
```

`x`, `y`: 0-100, top-left of the text, as a percentage of image width/height.
`fontSize`: percentage of image width (for `qr` it is the QR width).
Keys: `ticketNumber passengerName mobileNumber route bus seat travelDate departure fare status qr`.
Only fields present in the layout are printed. Unknown keys, out-of-range values and non-hex colours are rejected
with a validation error that lists every problem.

## Admin screen

Admin > Fleet > *Ticket design*: upload, drag fields onto the design (arrow keys nudge a focused field,
Shift = bigger steps), pick size/colour, **Preview with sample data**, **Save positions**.

## Security

* All dynamic values are HTML-encoded in the renderer; the on-screen ticket is shown in a sandboxed `iframe`.
* Upload is Admin-only, size-limited and signature-checked.
* Removed templates are soft-deleted; uploading again revives the row (the unique index on `BusId` stays valid).

## Add a field

1. Add the key to `TicketLayout.AllowedKeys` / `Default` and a case in `PrintTicketService.FieldValue`.
2. Add the key to `FieldKey` and `FIELD_SAMPLES` in the web app.
