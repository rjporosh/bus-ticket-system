# syntax=docker/dockerfile:1

# ============================================================
#  BUILD STAGE  — restore + compile + publish
# ============================================================
FROM mcr.microsoft.com/dotnet/sdk:10.0 AS build
WORKDIR /src

# Layered csproj restore (cache-friendly: source change korleo restore skip hbe)
COPY ["src/Core/BusTicketing.Domain/BusTicketing.Domain.csproj", "src/Core/BusTicketing.Domain/"]
COPY ["src/Core/BusTicketing.Application/BusTicketing.Application.csproj", "src/Core/BusTicketing.Application/"]
COPY ["src/Infrastructure/BusTicketing.Infrastructure/BusTicketing.Infrastructure.csproj", "src/Infrastructure/BusTicketing.Infrastructure/"]
COPY ["src/Presentation/BusTicketing.Api/BusTicketing.Api.csproj", "src/Presentation/BusTicketing.Api/"]
RUN dotnet restore "src/Presentation/BusTicketing.Api/BusTicketing.Api.csproj"

# Now copy the actual source and publish
COPY . .
WORKDIR /src/src/Presentation/BusTicketing.Api
RUN dotnet publish "BusTicketing.Api.csproj" -c Release -o /app/publish --no-restore

# ============================================================
#  RUNTIME STAGE  — minimal ASP.NET runtime + our app
# ============================================================
FROM mcr.microsoft.com/dotnet/aspnet:10.0 AS runtime
WORKDIR /app

# wget for HEALTHCHECK (base image Debian-slim e eta nei)
RUN apt-get update \
 && apt-get install -y --no-install-recommends wget \
 && rm -rf /var/lib/apt/lists/*

# Copy published app from build stage (owned by app user)
COPY --from=build --chown=app:app /app/publish .

# Pre-create writable runtime dirs for the non-root `app` user.
# Base image's /app is owned by root; without this the app user
# cannot create /app/logs at startup (CustomLogger crashes here).
# /app/keys for ASP.NET Core Data Protection if you configure it later.
RUN mkdir -p /app/logs /app/keys \
 && chown -R app:app /app

ENV ASPNETCORE_URLS=http://+:8080
ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080

# Switch to the non-root user that the .NET base image ships with (UID 1000)
USER app

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -qO- http://localhost:8080/health/live || exit 1

ENTRYPOINT ["dotnet", "BusTicketing.Api.dll"]