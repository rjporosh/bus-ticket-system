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

PDF scans are not accepted: convert the first page to PNG or JPEG.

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
