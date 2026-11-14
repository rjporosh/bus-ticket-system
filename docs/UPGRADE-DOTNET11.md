# .NET 11 upgrade notes

* All projects target `net11.0`; Docker images are `sdk:11.0` / `aspnet:11.0` (Ubuntu based, non-root `$APP_UID`).
* ASP.NET Core, JwtBearer, OpenApi, Mvc.Testing and `Microsoft.Extensions.*` are on 11.0.0.
* **EF Core stays on 10.0.15 (LTS) with Npgsql 10.0.3.** The only Npgsql provider for EF Core 11 is a release
  candidate pinned to EF Core RC builds, which cannot be mixed with EF Core 11 GA. EF Core 10 runs unchanged on the
  .NET 11 runtime. When `Npgsql.EntityFrameworkCore.PostgreSQL 11.x` ships stable, bump every `Microsoft.EntityFrameworkCore*`
  package and Npgsql together to 11.x, run `dotnet ef migrations has-pending-model-changes`, then the test suite.
* Pomelo (MySQL) and Oracle providers are on their latest releases for EF 9/10 and are unaffected by this choice.
* MediatR (12.4.1) and FluentAssertions (6.12.2) are intentionally **not** upgraded: later majors moved to commercial
  licences.
* Security pins: `MySqlConnector 2.6.2`, `System.Security.Cryptography.Pkcs 11.0.0`.
* Tooling: `dotnet tool update -g dotnet-ef` (tools 10.0.11 work but warn).

## Fixes found during the upgrade

* Container crashed at start (`/app/logs` not writable by the non-root user) and its health check used a missing `wget`.
* Non-cash payments failed on Postgres: the mock transaction reference was 52 characters for a `varchar(50)` column.
* `POST /booking/tickets/{id}/cancel` returned 204 with no body.
* Integration tests ignored `Database:Testing` and the JWT secret override (config was read before the test host
  applied it) and silently hit a real database.
* Ticket print page did not HTML-encode passenger data.
