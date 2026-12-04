# HANDOFF UPDATE — RealBus Rear-Aisle Seats + Immutable Bus-Specific PDF Tickets

**Handoff date:** 2026-12-04
**Scope source:** `Pasted text(1).txt` (the user's final implementation command; authoritative)
**Repository archive received:** `BusTicketingSystem.zip`
**Implementation status of this handoff pass:** **No source-code implementation was performed in this pass.** The repository was inspected and this handover was updated so the next agent can resume without repeating the initial audit.

> Important: Do not interpret the existing features listed below as completion of the new requested scope. This pass did not add rear-aisle seats, PDF template support, immutable template revisions, or generated PDF storage.

## 1. What was inspected / established

- The archive extracts to `BusTicketingSystem/` and contains the full solution, three frontend applications, tests, database artifacts, and existing handover documents.
- The working tree reported no uncommitted changes at inspection time (`git status --short` returned empty).
- Existing repository `ai-handover.md` is an older handover dated 2026-08-18, focused on authentication/localization. It remains useful historical context but does not describe the newly requested work.
- `docs/TICKET-TEMPLATES.md` documents an existing **image-based HTML print ticket** implementation, not the requested immutable PDF ticket pipeline.
- The existing ticket-template document says uploads currently accept PNG/JPEG/WebP, with PDF scans not accepted; it describes one mutable `BusTicketTemplates` row per bus and HTML rendering through `GET /api/v1/booking/tickets/{id}/print`.
- Existing ticket field keys documented there are `ticketNumber`, `passengerName`, `mobileNumber`, `route`, `bus`, `seat`, `travelDate`, `departure`, `fare`, `status`, and `qr`. The requested scope adds fields such as registration number and booking date, and requires a PDF output.
- The prior handover describes an existing RealBus `LastRowConfig` feature, but does **not** establish that additional rear-aisle chairs inside the final row exist. Do not assume that they do.
- The repository already has a substantial prior feature history. Preserve it; do not rewrite working booking, StandardGrid, HTML print, or template editor modules wholesale.

## 2. What was fixed in this pass

- Updated this root `ai-handover.md` with the authoritative new scope, inspected baseline, remaining work, acceptance checks, and an exact next-agent command.
- No application source, database schema, migrations, tests, or frontend files were changed in this pass.
- No builds or tests were run in this pass. Therefore, no new verification claim is made.

## 3. Existing functionality to reuse (verify in code before changing)

- RealBus layout and `LastRowConfig` support are described in the older handover.
- Booking uses real passenger `Ticket` records and existing ticket numbering. Continue using the existing `TicketNumber`; do not create a BookingReference field/entity.
- Existing image ticket-template upload/editor and HTML print endpoint are described in `docs/TICKET-TEMPLATES.md`. Extend the existing workflow where practical.
- Existing QR-code ticket functionality is described in the older handover. Reuse it if compatible; QR is optional if the existing architecture does not support it safely.
- Existing admin and client portals already contain booking/ticket workflows. Inspect the Next.js web client separately; do not assume it has the same implementation as Angular.

## 4. Required implementation — authoritative scope

Implement only:
1. Realistic RealBus seat layouts, including **0/1/2 additional passenger seats positioned inside the aisle gap of the final passenger row**.
2. Bus-specific uploaded ticket templates and **one independent immutable PDF per Ticket/Seat**.

The full authoritative requirements are in the user-provided `Pasted text(1).txt`. Read that file first if available. The critical requirements are summarized here:

### 4.1 Rear aisle seats — exact physical position

- These seats belong **inside the existing final passenger row**, in the middle aisle gap between the left and right seat groups.
- Never append another row after the last row.
- Never put them in any earlier row.
- Configured count must be exactly 0, 1, or 2.
- Preserve left/right groups and configured aisle gap.
- They must be real passenger Seat records with unique IDs and unique seat numbers, correct row and coordinates, and full booking/availability/sale/ticket support.
- Layout preview and all booking clients must show the same backend-calculated arrangement.
- Ordinary aisle spacing is not a seat.

### 4.2 Driver

- Display driver at front-right.
- Newly generated driver marker is visual-only and non-bookable, consumes no passenger numbering/count.
- Preserve old `IsDriver` records and IDs; keep backward compatibility and do not casually delete/migrate them.
- Existing driver rows must never become bookable passengers.

### 4.3 Frontends

All three must be consistent and consume backend coordinates/data:
- Angular Admin: bus configuration, seat-map preview/admin, ticket upload, PDF preview via pdf.js, field-position editor.
- Angular Client: realistic seat selection, rear aisle seats, driver marker, PDF view/download.
- Next.js Web Client: same seat arrangement/selection/availability, PDF view/download.
- Chair visual states: available, selected, sold/booked, out-of-service, driver. Show cushion, backrest/headrest, armrests, seat number, and driver/steering-wheel representation. Responsive mobile layout.
- Admin bus form: driver enable/disable, front-right position, aisle gap, per-row left/right counts, last-row left/right override, rear aisle count 0/1/2, and live preview if practical.

### 4.4 PDF template and immutable history

- Admin upload: PDF, JPG/JPEG, PNG. Validate file signatures, not only extension or MIME. Retain existing image upload compatibility.
- Reuse/extend the template editor for dynamic field positions. Required fields: Ticket Number, Bus Number, Registration Number (if applicable), Passenger Name/Phone, Route, Journey Date, Departure Time, Seat Number, Fare, Booking Date, QR if supported.
- Render the actual uploaded template; do not substitute a generic design.
- Generate one independent PDF for each Ticket/Seat.
- **Historical immutability:** each generated ticket must retain the exact template revision/content and field positions used at issue time. Replacing a bus template must not alter old tickets. Retry must use the original revision, never the latest one.
- Store generated PDF bytes in the database, consistent with existing storage patterns. Add `GeneratedTickets` only if necessary.
- Make generation idempotent and retry-safe; PDF failures must not duplicate paid bookings/tickets.
- Authenticated endpoint, e.g. `GET /api/v1/booking/tickets/{id}/pdf`, must enforce existing ticket ownership/authorization and return `application/pdf` with a correct filename.
- PDFsharp is approved only if its actual PDF import/edit/render capabilities and license fit. Do not add AGPL dependencies without approval. pdf.js is approved for Angular Admin preview.

### 4.5 Six decisions — immutable

1. Use existing `TicketNumber`; no separate BookingReference entity/column.
2. One independent PDF per Ticket/Seat.
3. Store generated PDF bytes in the database.
4. PDFsharp only after compatibility verification; no AGPL without explicit approval.
5. pdf.js for Angular Admin PDF preview.
6. Preserve existing `IsDriver` records and IDs; render front-right and maintain booking compatibility.

## 5. Suggested execution order (do not redo the audit)

1. Read this handover and the authoritative pasted specification. Inspect current code in the exact affected areas only.
2. Inspect domain Seat/SeatLayout/RealBusConfig entities, generation service, DTOs, availability query, booking/selling/availability handlers, API endpoints, and existing tests. Trace the entire seat lifecycle.
3. Trace existing ticket-template entity/configuration/upload/editor/HTML renderer, ticket issue transaction, authorization, and storage conventions. Check all three frontends.
4. Write a concise implementation map with exact files and migration decision, then proceed directly to code in the same run. Do not stop at another audit or plan.
5. Implement backend domain/API/data logic first, with tests. Centralize coordinate calculation in one backend service/class and make all relevant APIs use it.
6. Implement the Angular Admin, Angular Client, and Next.js UI consistently. Reuse existing components and styles where possible.
7. Implement template revisions/snapshots and immutable per-ticket PDF storage/generation. Confirm library capabilities and licensing before adding a dependency.
8. Add/adjust unit and integration tests. Build/test every frontend and backend where environment permits.
9. Update `docs/TICKET-TEMPLATES.md`, root `ai-handover.md`, and relevant release notes with actual verified outcomes.
10. Package the complete repository as a ZIP for handoff only if asked; never claim tests/builds passed unless commands actually passed.

## 6. Acceptance checklist for the next agent

- [ ] Rear aisle count 0 renders no aisle seats.
- [ ] Count 1 renders exactly one bookable seat in the aisle gap of the final row.
- [ ] Count 2 renders exactly two bookable seats in that same gap/final row.
- [ ] No additional row is created after the final row.
- [ ] Left/right groups and aisle width remain correct.
- [ ] Seat IDs/numbers are unique; all booking, availability, selling, and ticket paths support these seats.
- [ ] Driver is front-right, visual-only for new layouts, and excluded from passenger counts/numbering/booking.
- [ ] Legacy `IsDriver` rows and IDs remain compatible and non-bookable.
- [ ] Backend coordinate logic is centralized; all three frontends use the same API coordinates.
- [ ] All three frontends show consistent chair shapes and state styling.
- [ ] Admin configuration exposes all requested RealBus settings and validates count 0–2.
- [ ] PDF/JPG/JPEG/PNG template upload works with signature validation; existing image compatibility retained.
- [ ] Field editor supports the required dynamic fields and PDF preview uses pdf.js in Admin.
- [ ] One independent PDF is generated per ticket/seat and matches the uploaded template.
- [ ] Ticket PDF bytes and exact template revision/positions are immutable per ticket.
- [ ] Retry uses the original revision and is idempotent.
- [ ] PDF generation failure cannot duplicate a paid booking/ticket.
- [ ] Authenticated PDF endpoint enforces existing ownership/authorization.
- [ ] StandardGrid and existing booking behavior remain intact.
- [ ] Backend + all frontend builds/tests pass, or each unverified command and reason is reported.

## 7. Verification commands

Run from repository root (adjust only if project scripts show different names):

```bash
dotnet build BusTicketingSystem.sln
dotnet test tests/BusTicketing.UnitTests/
dotnet test tests/BusTicketing.IntegrationTests/

cd frontend/bus-ticketing-admin && npm ci && npm run build
cd ../bus-ticketing-client && npm ci && npm run build
cd ../bus-ticketing-web && npm ci && npm run build
```

Also run frontend test scripts if present (`npm run` to inspect scripts). If the .NET SDK, NuGet, PostgreSQL, or another dependency is unavailable, report it explicitly and do not mark backend verification complete.

## 8. Exact command for the next AI agent

Paste the following as the next agent's first instruction after uploading/opening this repository:

```text
Continue implementation in the existing BusTicketingSystem repository from the exact current state. Read root ai-handover.md and the authoritative user specification (Pasted text(1).txt) first. Treat the six architectural decisions and all acceptance criteria in that specification as immutable.

Do not repeat a broad audit, do not rewrite working modules, and do not stop after another plan. Inspect only the exact code paths needed to validate the handover, then implement the remaining work end-to-end.

CRITICAL SEAT POSITION: additional rear aisle seats are INSIDE THE EXISTING LAST PASSENGER ROW, physically in the middle aisle gap between the existing left and right seat groups. They are NOT behind the last row and must NOT create a new row. Count is exactly 0, 1, or 2. They are real uniquely identified, numbered, bookable passenger Seat records. Preserve left/right groups and aisle spacing. Driver is front-right, visual-only for new layouts, not numbered/bookable; preserve all existing IsDriver records and IDs.

Centralize backend seat-coordinate calculation and make all seat/layout/availability/booking APIs and all three frontends (Angular Admin, Angular Client, Next.js Web Client) use the same coordinates. Implement realistic responsive chair visuals and all requested RealBus configuration controls. Preserve StandardGrid and existing booking behavior.

Implement bus-specific PDF/JPG/JPEG/PNG template upload with file-signature validation, field-position editing, pdf.js preview in Angular Admin, and actual template-preserving PDF generation. Generate one independent PDF per Ticket/Seat, store bytes in the database, and snapshot the exact template revision/content/field positions per issued ticket. Replacing a bus template must never alter old tickets. Retry must use the original snapshot and be idempotent; failures must not duplicate paid bookings/tickets. Add an authenticated ownership-protected GET /booking/tickets/{id}/pdf endpoint returning application/pdf.

Use existing TicketNumber; do not add BookingReference. PDFsharp is conditional on verified import/edit/render capability and acceptable license; never introduce AGPL without approval. Preserve existing IsDriver records/IDs. Use pdf.js for Admin preview.

Before adding dependencies, verify library API compatibility, license, and framework compatibility. Avoid migrations unless necessary; explain any required migration and why. Add focused unit/integration tests. Build and test backend plus all three frontends. Do not touch email, SMS, payments, notifications, or unrelated features.

Do not claim anything is verified unless the command actually passed. Update ai-handover.md and docs/TICKET-TEMPLATES.md with exact files changed, migrations, completed fixes, test/build outputs, and remaining work. When context/token budget is getting low, STOP immediately at a clean point: update ai-handover.md with what was completed, exact files and verification, what remains, and this same precise continuation instruction; then return the whole repository as a ZIP. Do not start speculative refactors or redo completed work.
```


---

# Previous handover history

# AI Handover — Auth Response & Localization Fix Pass

**Date:** 2026-08-18
**Branch:** `main`
**Commits this pass:** `e2268d0` … `6708b6a` (4 commits on top of the previous pass's
`db6152f..8157674`, see `git log db6152f^..6708b6a`)
**Source task:** continue the i18n hardcoded-string sweep left in section 2 of the
previous version of this file (auth screens, shared shell, common buttons).

Read this top to bottom before touching the code. Section 1 is what's done and verified.
Section 2 is what's left, in priority order, with concrete pointers. Section 3 is the
exact prompt to hand to the next agent (or to run yourself).

---

## 1. Completed & verified

### 1.1 Backend — Login/Register/Refresh returned 204 with no tokens (FIXED)

**Root cause:** `AuthController.cs` called `result.ToApiResult(_localizer)` and the
positional `_localizer` argument made C# overload resolution silently bind to the
non-generic `ToApiResult(this Result, ...)` overload instead of the generic
`ToApiResult<T>` one, discarding the `AuthResponseDto` value and returning 204.

**Fix (commit `db6152f`):** changed `Login`, `Register`, `Refresh` in
`src/Presentation/BusTicketing.Api/Controllers/V1/AuthController.cs` to pass
`result.ToApiResult(localizer: _localizer);` as a named argument. `Logout` was left
untouched (204 is correct there).

**Still not independently verified — see 2.2 below.** No .NET SDK and no reachable
NuGet source in either this sandbox or the previous one. The fix is a two-token
argument-order change with no new symbols, so compile-time risk is low, but it has
**never actually been built or test-run** against real MSBuild/xUnit in any pass so far.

### 1.2 Frontend — i18n assets 404 (FIXED, build-verified)

**Root cause:** `angular.json` for both apps only copied `public/` into build output;
`src/assets/i18n/*.json` were never emitted, so `GET /assets/i18n/en.json`/`bn.json`
404'd at runtime.

**Fix (commit `28bce8c`):** added `{ "glob": "**/*", "input": "src/assets" }` to the
assets array in the `build`/`test` targets of both `angular.json` files.

**Verified again this pass:** `npx ng build --configuration development` succeeds for
both apps with zero errors, and `dist/*/browser/i18n/en.json` + `bn.json` are present
with all newly-added keys (see 1.5–1.8 below) intact in the built output.

### 1.3 Frontend — TranslatePipe reached into private internals (FIXED, build-verified)

`TranslatePipe` in both apps calls `translateService.getSync(key, interpolateParams)`
instead of bracket-accessing a private field. Template API unchanged. (Commit `8fe8f9e`.)

### 1.4 Frontend — silent translation-load failures (FIXED, build-verified)

`TranslateService.loadLanguage()` now logs a `console.error` on failed fetch before
falling back to `{}`. (Commit `afc7bdb`.)

### 1.5 Client login screen — hardcoded strings (FIXED, build-verified)

**Commit `e2268d0`.** `LoginComponent`'s inline template had zero `| translate` usage.
Wired title, subtitle, both field labels, both validation messages, the submit button,
and the register-link footer to existing keys (`app.loginTitle`, `app.loginSubtitle`,
`app.usernameRequired`, `app.password`, `app.passwordRequired`, `app.signIn`,
`app.dontHaveAccount`, `app.registerNow`). The API-error fallback string lives in the
`.subscribe({ error })` TS callback, not the template, so it can't use the pipe —
injected `TranslateService` and used `getSync('app.invalidCredentials')` there instead,
mirroring the pattern already used by `LanguageSwitcherComponent`.

**New key added** (missing from both locales, added together in the same commit):
`app.usernameOrEmail` — "Username or Email" / "ব্যবহারকারী নাম বা ইমেইল". The field's
actual label is broader than the existing `app.username` ("Username"), so reusing that
key would have silently narrowed the label's meaning.

`app.loginSubtitle` (added dead/unused in `8157674`) matched this screen's actual
subtitle text verbatim and was wired up as-is — no changes needed.

### 1.6 Client register screen — hardcoded strings (FIXED, build-verified)

**Commit `92cb15d`.** Same treatment as 1.5: all template strings wired to
`| translate`; the `Swal.fire(...)` success dialog and the API-error fallback (both TS
code) use `TranslateService.getSync(...)`.

**Data bug found and fixed:** `app.passwordMinLength` said "at least 6 characters" in
both `en.json`/`bn.json`, but this screen's validator (and the admin user-creation
form's validator) actually enforces `Validators.minLength(8)`. This key had **zero
usages anywhere in the codebase** before this commit — confirmed via
`grep -rn "passwordMinLength"` — so it was safe to correct rather than introduce a
second, differently-named key. Both locale values now say "8 characters".

**New keys added** (both locales, real Bengali, not transliteration):
`app.registerSubtitle`, `app.usernameMinLength`, `app.emailRequired` (distinct from the
pre-existing `app.emailInvalid`, which only covers the format-invalid case),
`app.accountCreated`, `app.accountCreatedMessage`, `app.registrationFailed`.

### 1.7 Admin login screen — hardcoded fallback (FIXED, build-verified)

**Commit `a7326d7`.** The admin login template was *already* fully translated from an
earlier pass (title, subtitle, labels, validation errors, submit button, example-users
hint all used `| translate`). The one gap was the TS-side fallback error string
`'Invalid username or password.'` in the `.subscribe({ error })` handler — replaced with
`this.translate.getSync('app.invalidCredentials')`. No new key needed; it already
existed in `frontend/bus-ticketing-admin/src/assets/i18n/{en,bn}.json`.

### 1.8 Shared shell/layout — audited both apps (FIXED where needed, build-verified)

- **Client `ShellComponent`:** already fully translated (brand, nav links, online/offline
  status, logout/login/register buttons, footer copyright). No changes needed.
- **Client & admin `LanguageSwitcherComponent`:** both correctly show only the literal
  language codes `EN` / `BN` — these are not translatable prose, left as-is.
- **Admin `ShellComponent`:** had four hardcoded strings — sidebar brand title
  ("Bus Ticketing"), brand subtitle ("Dispatch Console"), the "Sign out" menu item, and
  the "Account menu" aria-label on the user-menu trigger button. Fixed in commit
  `6708b6a`. The aria-label uses `[attr.aria-label]="'app.accountMenu' | translate"`
  since Angular attribute bindings need that form rather than the pipe inline in a
  static attribute.

  **New keys added** (both locales): `app.brandTitle` ("Bus Ticketing" / "বাস টিকেটিং" —
  kept deliberately separate from the existing `app.title`, "Bus Ticketing System", so
  the sidebar's shorter text isn't silently changed by reuse), `app.dispatchConsole`,
  `app.accountMenu`, `app.signOut` (kept distinct from the pre-existing `app.logout`,
  "Logout", which is a different label already used elsewhere in the admin app).

  **Not translated:** the "v1.0.0 · MVP" build-version stamp in the sidebar footer — a
  version tag, not natural-language UI copy, per the task's instruction not to translate
  code-like identifiers.

### 1.9 Translation key coverage for everything touched this pass (AUDITED)

Every key referenced via `| translate` or `getSync(...)` in the files touched this pass
(both login screens, both register/shell files above) was confirmed present in **both**
`en.json` and `bn.json` for its app, with real (non-transliterated) Bengali text. No
en/bn mismatches were introduced.

### 1.10 Build verification this pass

- `npm install` — clean, zero errors, both apps (re-verified fresh in this sandbox).
- `npx ng build --configuration development` — zero errors, both apps. Confirmed
  `dist/*/browser/i18n/en.json` and `bn.json` are present and contain every new key
  added in 1.5–1.8.
- `npx ng build --configuration production` — **still blocked in this sandbox** by the
  exact same issue as the previous pass: font inlining fails on
  `fonts.googleapis.com` returning `403` (`x-deny-reason: host_not_allowed` from the
  sandbox's egress proxy — confirmed via direct `curl`), for **both** apps. This is the
  sandbox's network allowlist, not a code defect — the build gets past full compilation
  and into the optimization/font-inlining stage for both apps before failing, which is
  the same signal as before. **A real zero-error/zero-warning production build has
  still never been obtained in any sandbox pass.** The next agent must run this with
  normal internet access.

---

### 1.11 Common dialog buttons — FIXED IN THIS PASS (source diff completed; build not verified)

Added the existing standalone `TranslatePipe` to the eight components identified in
2.1 and wired only the identified generic dialog/step buttons to existing locale keys:

- Client `frontend/bus-ticketing-client/src/app/features/my-tickets/my-tickets.component.ts`:
  QR dialog `Close` → `app.close`.
- Admin `schedules.component.ts`, `users.component.ts`, `stations.component.ts`,
  `buses.component.ts`, `roles.component.ts`, and `routes.component.ts`:
  dialog `Cancel` → `app.cancel`; dialog `Save` → `app.save`.
- Admin `buses.component.ts`: template-preview dialog `Close` → `app.close`.
- Admin `booking.component.ts`: the handover-identified passenger-step `Back` button
  (the one at the former line 260) → `app.back`. Other wizard Back buttons were left
  untouched, per the narrow scope of item 2.1.

No other headers, table columns, form labels, toasts, or feature strings were changed.
No locale keys were added: `app.save`, `app.cancel`, `app.close`, and `app.back` already
exist in both `en.json` and `bn.json` in both Angular apps. Verified the English values
and Bengali values (`সংরক্ষণ`, `বাতিল`, `বন্ধ`, `পিছনে`) by reading both JSON files.

**Build verification is pending:** `npm install` was attempted in both Angular app
folders but stalled on npm registry DNS failures (`EAI_AGAIN` for
`registry.npmjs.org`) and timed out. No Angular build could be run in this environment;
therefore this source change is not yet compile-verified. `git diff --check` was run;
whitespace issues introduced by this pass were corrected. No claim of zero build
warnings/errors or runtime verification is made.

## 2. Remaining work (in priority order)

### 2.1 Common-buttons/messages sweep — COMPLETED IN SOURCE; BUILD PENDING

The exact narrow pass described above is now implemented in the eight listed files.
Only the generic Save/Cancel/Close/Back buttons identified in the previous audit were
wired. See section 1.11 for exact files, keys, and scope boundaries. No full-screen
translation was attempted.

**Remaining localization work:** full translation of the remaining hardcoded strings
is still pending for client booking, search, and my-tickets, plus admin schedules, users,
booking, stations, buses, roles, and routes-mgmt. Treat one screen at a time as a
separate tracked effort; audit both locale files, add missing keys to both together,
wire the screen, verify a development build, commit, and stop.

### 2.2 Full build verification — STILL BLOCKED IN THIS ENVIRONMENT

- `npm install` was run in both `frontend/bus-ticketing-admin` and
  `frontend/bus-ticketing-client`. Both attempts stalled fetching packages from
  `registry.npmjs.org` with DNS errors (`EAI_AGAIN`) and timed out. The resulting
  installs did not provide a usable local Angular CLI (`node_modules/.bin/ng` absent
  when checked).
- `npm run build:prod` was explicitly attempted in both apps. Both commands exited
  with status 127 because the local Angular CLI was unavailable (`sh: 1: ng: not found`)
  after the failed dependency installs. Thus neither production build reached Angular's
  compiler or font-inlining stage; the previous `fonts.googleapis.com` 403 was not
  reproduced or rechecked in this pass.
- `ng build --configuration development` was not run because the same local CLI was
  unavailable. The previous handover's development-build successes remain historical
  results only; they do not verify this pass's changes.
- Production build status remains unknown in this environment. The earlier pass
  documented the recurring `fonts.googleapis.com` 403 (`host_not_allowed`) during
  production font inlining; if that exact failure recurs in a network-enabled build
  environment, record it explicitly and do not call a development build production
  verification.
- `dotnet build BusTicketingSystem.sln`, `dotnet test` for the integration-test
  project, and `dotnet test` for the unit-test project were each attempted; all exited
  immediately with `dotnet: command not found`. The auth fix in `db6152f` remains
  unverified by MSBuild/xUnit. Run these in an environment with the matching .NET SDK
  and working NuGet access.
- No build or test result from this pass supports a zero-warning/zero-error claim.

### 2.3 Runtime/manual verification — STILL NOT DONE

Unchanged from the previous handover — no way to run the .NET API + Angular dev servers
together in this sandbox (no dotnet). None of the following has been exercised:
- Login/Register return 200 + full `AuthResponseDto` body.
- `/assets/i18n/en.json`/`bn.json` return 200 from **running** dev servers (the
  build-output check in 1.10 is a strong proxy but not the same as an HTTP 200 from
  `ng serve`).
- Switching EN → BN and back changes visible UI text in a real browser, including the
  newly-wired strings from this pass.
- Tokens persist in the browser after login/register.
- No regression in booking, route, bus, payment, notification, or refresh-token flows.

---

## 3. Next-agent command

```text
Continue the BusTicketingSystem auth/i18n verification pass from the exact repository
state. Read the auth/i18n portion of root ai-handover.md, especially sections 1.11 and
2.1–2.3. Do not redo the completed common-button source edits or any earlier auth/i18n
fixes.

First, install dependencies in frontend/bus-ticketing-admin and
frontend/bus-ticketing-client (`npm install`), then run `ng build --configuration
production` in each app. If the known fonts.googleapis.com 403 occurs, record the exact
failure; do not substitute a development build as production verification. Also run
`ng build --configuration development` for both apps once dependencies are available
to compile-check the common-button edits.

Next, with a working matching .NET SDK and NuGet access, run `dotnet build` on the full
solution and `dotnet test` (at minimum AuthControllerTests.cs and ResultTests.cs).
Then run the API and both Angular dev servers if the environment supports it, and
manually verify AuthResponseDto responses, i18n asset HTTP 200s, EN/BN switching,
token persistence, and no booking/route/bus/payment/notification/refresh-token
regressions.

Do not translate additional screens unless build verification is available and time
allows. If doing that follow-up, pick exactly ONE screen from the pending list in 2.1,
audit it completely against en.json and bn.json, add missing keys to both with real
Bengali translations, wire it, run the development build, commit it separately, and
stop. Update this handover with exact completed/pending screens and verification.

Use Conventional Commits with a body explaining root cause and fix. Do not modify the
database schema or unrelated features. Do not claim zero warnings/errors or runtime
success unless actually verified. Preserve full git history when packaging the repo.
```
