# AI Handover — RealBus Seat Persistence + Admin Ticket Template UI

**Date:** 2026-12-04
**Branch:** `upgrade/dotnet11-nextjs-dynamic-tickets`
**Input archive:** `BusTicketingSystem_handoff.zip`
**Current state:** Implementation pass completed; build/test verification is blocked by missing .NET SDK and incomplete npm dependency installation. Do not claim the project is build-clean until verified in a complete environment.

## 1. User request / acceptance criteria

- RealBus final passenger row must support 0, 1, or 2 actual passenger seats placed in the aisle gap, without creating a new row.
- Admin must be able to save this configuration for an existing bus; previously only the create form sent the setting.
- Driver position is visual-only. It must not be counted as a passenger seat or sold as a ticket.
- Seat appearance should be chair-like and consistent across Admin, Angular Client and Next.js Web Client.
- The existing bus-specific ticket-template API already exists. Implement its workflow in the Admin UI; do not duplicate the backend feature.
- Preserve seat IDs and ticket references. If a seat-count reduction would require removing seats, reject it rather than deleting historical records.
- Return the full project ZIP including `.git` history. Keep this handover updated with exact verification status and a next-agent continuation prompt.

## 2. Completed in this pass

### 2.1 Existing-bus RealBus seat configuration now saves

- Extended `UpdateBusCommand` / `UpdateBusRequest` with optional `LayoutConfigJson`.
- Admin Fleet > Edit Bus now exposes the rear-aisle seat selector for existing RealBus buses and submits the configuration through the existing bus update endpoint.
- The update handler loads the existing seat collection, updates the layout config, adds the additional final-row `Seat` entities, and updates `Bus.TotalSeats`.
- Only additive capacity changes are supported. Reducing final-row passenger capacity is rejected with a validation message because seats may be referenced by ticket history. No existing seat is deleted or replaced.
- Validation covers rear aisle seats (0–2), aisle gap (0–3), and left/right group values (0–10).
- The final-row aisle seats remain within the existing last row. Their persisted IDs are recorded in `RealBusConfig.RearAisleSeatIds`, so both backend layout and availability DTO mappers position the actual new seat records in the aisle rather than shifting an existing passenger seat into it. Older configs without IDs retain the legacy index-based mapping.
- Admin edit form initializes its row/column values from the existing bus, not hardcoded 6×4 defaults.

### 2.2 Driver is no longer a passenger seat

- Newly generated RealBus layouts label the driver position `DRIVER`, with `ColumnNumber = 0`.
- The first passenger seat is now `A1`; the driver is not `A1`.
- `Bus.TotalSeats` and `Bus.AssignSeatLayout` count only seats where `IsDriver == false`.
- Admin capacity preview no longer adds the driver to passenger capacity.
- Existing single-ticket and batch-ticket sale handlers retain the `IsDriver` sale guard, protecting legacy driver records too.
- Existing legacy driver rows are not automatically renamed; their IDs are preserved and sale protection remains active.

### 2.3 Admin ticket-template UI implemented using existing APIs

Added a Ticket Design action to each bus row in Admin Fleet. The dialog supports:
- Reading current template settings and loading the saved template image.
- Uploading PNG, JPEG or WebP (client-side 5 MB/type checks; server remains authoritative).
- Editing the existing field-placement JSON.
- Saving/replacing the image and field layout.
- Saving field layout without re-uploading.
- Opening the existing sample HTML preview endpoint.
- Removing the custom design and reverting to the system-generated ticket.

Added `BusesService` methods and endpoint constants for:
- `GET /buses/{id}/ticket-template`
- `GET /buses/{id}/ticket-template/image`
- `GET /buses/{id}/ticket-template/preview`
- `PUT /buses/{id}/ticket-template`
- `PUT /buses/{id}/ticket-template/layout`
- `DELETE /buses/{id}/ticket-template`

The preview API returns HTML, so `ApiService.getText()` was added rather than parsing HTML as JSON.

**Scope limitation:** this first Admin UI is an upload + JSON field-placement editor + sample preview. It is not a drag-and-drop canvas. Backend currently accepts PNG/JPEG/WebP and renders HTML; PDF template upload and generated PDF ticket files are not implemented. Do not advertise PDF functionality.

### 2.4 Seat visuals across portals

The previous uncommitted handoff changes already converted the Angular Admin and Angular Client seat CSS to chair-like silhouettes. Next.js Web Client already used chair-like pseudo-elements. These changes are retained in the current working tree and included in the commit for this pass. Verify the three actual portals together before release.

### 2.5 Tests added

Added domain tests for:
- Adding one real rear-aisle seat to an existing RealBus layout while preserving existing seat IDs.
- Rejecting a reduction in final-row seat count.
- Driver labelled `DRIVER`, passenger `A1`, and driver excluded from passenger capacity.

Existing tests for 0/1/2 rear aisle seats and invalid values are retained.

## 3. Important implementation notes / remaining risks

1. **No build/test verification yet.** `dotnet` is not installed in this execution environment. `npm ci` timed out; offline install failed because `zone.js` was not cached. A build attempt against the incomplete `node_modules` failed because the Angular CLI executable was unavailable (`ng: Permission denied`). No backend or frontend test suite has passed in this environment.
2. The existing-bus edit flow currently supports adding rear-aisle capacity, not reducing it. This is intentional to avoid deleting historical seat identities. If removal is later required, first query all tickets (including cancelled/history records), define a safe migration/retirement strategy, and preserve ticket rendering semantics.
3. The `UpdateRealBusConfig` method appends the additional seat records while the DTO coordinate mapper positions the final-row seats by ordered passenger seat index. Verify seat numbering and visual positions with actual seeded buses, especially when a driver is configured and when the last row has a custom left/right split.
4. The driver label change applies to newly generated layouts. Existing legacy driver seats may still have an `A1` label; they remain marked `IsDriver`, displayed as driver positions, excluded from passenger counts on bus edits, and blocked by sale handlers. Do not bulk rename legacy seats without checking ticket history.
5. Admin ticket-template UI edits placement JSON directly. A future UI improvement can replace the JSON editor with a drag-and-drop field overlay, but keep the current API contract and field validation.
6. Ticket-template backend remains image-backed HTML/print only. No PDF upload, immutable template revision snapshots, per-ticket PDF generation, PDF storage, or PDF download endpoint exists.
7. The Admin upload dialog validates type/size on the client, but server signature validation and 5 MB limits remain authoritative. Test malformed files and API errors.
8. Do not claim “0 warnings / 0 errors / 0 runtime errors” until all builds, tests and browser flows have been run successfully.

## 4. Files changed in this pass / retained working tree

- `src/Core/BusTicketing.Domain/Entities/Bus.cs`
- `src/Core/BusTicketing.Domain/Entities/SeatLayout.cs`
- `src/Core/BusTicketing.Application/Features/Buses/BusFeature.cs`
- `src/Presentation/BusTicketing.Api/Controllers/V1/BusesController.cs`
- `tests/BusTicketing.UnitTests/Domain/SeatLayoutTests.cs`
- `frontend/bus-ticketing-admin/src/app/core/config/api-endpoints.ts`
- `frontend/bus-ticketing-admin/src/app/core/services/api.service.ts`
- `frontend/bus-ticketing-admin/src/app/core/services/feature-services.ts`
- `frontend/bus-ticketing-admin/src/app/features/buses/buses.component.ts`
- `frontend/bus-ticketing-admin/src/app/features/booking/booking.component.ts`
- `frontend/bus-ticketing-client/src/app/features/booking/booking.component.ts`
- `src/Core/BusTicketing.Application/Features/Booking/GetAvailableSeats.cs`
- `src/Core/BusTicketing.Application/Features/Booking/SellTicket.cs`
- `src/Core/BusTicketing.Application/Features/Booking/SellTicketsCommand.cs`
- `src/Core/BusTicketing.Application/Features/SeatLayouts/SeatLayoutFeature.cs`
- `docs/TICKET-TEMPLATES.md`
- `ai-handover.md`

Some frontend seat visual and booking changes were already present as uncommitted work in the supplied archive; they are intentionally retained and committed with this pass.

## 5. Verification performed

| Check | Result |
|---|---|
| `git diff --check` | Passed (no whitespace errors) |
| .NET build / xUnit | Not run — `dotnet` executable is unavailable |
| Admin `npm ci` | Timed out in this environment |
| Admin offline `npm ci` | Failed — required package tarball not cached |
| Admin `npm run build` | Not completed — incomplete install, Angular CLI executable unavailable |
| Angular Client build/tests | Not run |
| Next.js Web build/tests | Not run |
| Browser/runtime verification | Not run |

Run the complete verification below in an environment with .NET 11 SDK, Node 22/npm and network access to the configured package feeds.

## 6. Required next work — exact order

1. Read this file first. Inspect current commit and `git status`; do not redo the repository-wide audit.
2. Restore NuGet/npm dependencies and run backend build + all unit/integration tests.
3. Build/test Admin Angular, Client Angular and Next.js Web separately; fix all warnings/errors rather than suppressing them.
4. Verify create and edit of RealBus layouts with rear aisle values 0, 1, 2. Confirm no new row is created, final-row gap seats are chair-shaped, passenger seat A1 is distinct from driver, and `Bus.TotalSeats` excludes the driver.
5. Verify existing-bus update preserves all prior seat IDs and ticket references. Test an attempted capacity reduction and confirm it returns a validation response without changing the database.
6. Verify single and batch ticket sales cannot sell either new or legacy driver positions.
7. In Admin > Fleet > Ticket Design, test upload, saved image load, JSON layout save, sample preview, remove/revert, bad MIME/signature, oversized file, and concurrent update errors.
8. Test the same seat layout in all three portals against the same bus and schedule. Check mobile/responsive layout and seat-state colours.
9. Update this handover with exact command outputs and any remaining issues. Only claim zero build warnings/errors/runtime errors if the complete checks prove it.
10. If the execution budget is low, stop cleanly, update this handover, commit the work with a professional conventional commit message, and return a ZIP containing the complete `.git` history.

## 7. Exact continuation prompt for the next agent

```text
Continue in the existing BusTicketingSystem repository at the current HEAD. Read root ai-handover.md first and inspect git status. Do not redo the broad repository audit.

The previous pass implemented:
- Existing RealBus edit now saves LayoutConfigJson and adds real passenger seat records for RearAisleSeats 0–2 in the existing final row only.
- Capacity reduction is intentionally rejected to preserve seat IDs and ticket history.
- Newly generated driver position is labelled DRIVER at column 0; passenger A1 is separate. Driver seats are excluded from Bus.TotalSeats and blocked by sale handlers.
- Admin Fleet has a Ticket Design dialog using the existing bus ticket-template APIs: upload PNG/JPEG/WebP, load image, edit/save field-placement JSON, sample HTML preview, and remove template.
- Existing chair-like visuals in Angular Admin, Angular Client and Next.js Web Client are retained.

First restore dependencies. Run:
  dotnet restore BusTicketingSystem.sln
  dotnet build BusTicketingSystem.sln --no-restore
  dotnet test BusTicketingSystem.sln --no-build
  cd frontend/bus-ticketing-admin && npm ci && npm run build && npm test -- --watch=false
  cd ../bus-ticketing-client && npm ci && npm run build && npm test -- --watch=false
  cd ../bus-ticketing-web && npm ci && npm run build

Adjust the frontend commands only if package.json scripts show the actual project script names. Run them from the correct project directories and record exact output.

Fix compile warnings/errors/runtime errors. Then verify all three portals against the same RealBus: rear aisle 0/1/2, final-row-only seats, chair silhouettes, driver is not passenger A1 and is not included in passenger capacity, ticket sale rejects driver, seat identity/history preservation, and attempted seat-count reduction safely fails. Verify Admin ticket-template upload/image load/layout save/preview/remove and invalid/oversized file handling.

Do not claim PDF support: current template API is image-backed HTML/print only. Do not implement an unrequested new PDF pipeline during this validation pass unless explicitly asked. Update ai-handover.md with exact verification results, commit using a conventional commit message, and return a complete ZIP including the full .git history. If any build/test cannot be run, state exactly why and leave a precise continuation note.
```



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
