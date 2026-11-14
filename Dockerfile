# syntax=docker/dockerfile:1

FROM mcr.microsoft.com/dotnet/sdk:11.0 AS build
WORKDIR /src

COPY ["src/Core/BusTicketing.Domain/BusTicketing.Domain.csproj", "src/Core/BusTicketing.Domain/"]
COPY ["src/Core/BusTicketing.Application/BusTicketing.Application.csproj", "src/Core/BusTicketing.Application/"]
COPY ["src/Infrastructure/BusTicketing.Infrastructure/BusTicketing.Infrastructure.csproj", "src/Infrastructure/BusTicketing.Infrastructure/"]
COPY ["src/Presentation/BusTicketing.Api/BusTicketing.Api.csproj", "src/Presentation/BusTicketing.Api/"]
RUN dotnet restore "src/Presentation/BusTicketing.Api/BusTicketing.Api.csproj"

COPY . .
WORKDIR /src/src/Presentation/BusTicketing.Api
RUN dotnet publish "BusTicketing.Api.csproj" -c Release -o /app/publish --no-restore

FROM mcr.microsoft.com/dotnet/aspnet:11.0 AS runtime
WORKDIR /app

# The .NET 11 runtime image is Ubuntu-based and has neither wget nor curl; curl powers HEALTHCHECK.
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl \
 && rm -rf /var/lib/apt/lists/*

COPY --from=build /app/publish .

# Runtime/build/query logs are written under /app/logs; the non-root user must own it.
RUN mkdir -p /app/logs && chown -R $APP_UID:$APP_UID /app/logs

ENV ASPNETCORE_URLS=http://+:8080
ENV ASPNETCORE_ENVIRONMENT=Production
EXPOSE 8080

# Built-in non-root user shipped with the official .NET images (UID 1654).
USER $APP_UID

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD curl -fsS http://localhost:8080/health/live || exit 1

ENTRYPOINT ["dotnet", "BusTicketing.Api.dll"]
