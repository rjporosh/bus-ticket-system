using Asp.Versioning;
using BusTicketing.Api.Authorization;
using BusTicketing.Api.Hubs;
using BusTicketing.Api.Middleware;
using BusTicketing.Application;
using BusTicketing.Application.Common.Interfaces;
using BusTicketing.Domain.Enums;
using BusTicketing.Infrastructure;
using BusTicketing.Infrastructure.Persistence;
using BusTicketing.Infrastructure.Services;
using HealthChecks.UI.Client;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.AspNetCore.Localization;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Localization;
using Scalar.AspNetCore;
using Serilog;

Log.Logger = new LoggerConfiguration()
    .Enrich.FromLogContext()
    .Enrich.WithEnvironmentName()
    .WriteTo.Console()
    .CreateLogger();

ICustomLogger? customLogger = null;

try
{
    var builder = WebApplication.CreateBuilder(args);

    var logsRootPath = Path.Combine(builder.Environment.ContentRootPath, "logs");
    customLogger = new CustomLogger(logsRootPath);
    builder.Services.AddSingleton<ICustomLogger>(customLogger);

    builder.Host.UseSerilog((context, services, configuration) => configuration
        .ReadFrom.Configuration(context.Configuration)
        .ReadFrom.Services(services)
        .Enrich.FromLogContext()
        .Enrich.WithEnvironmentName()
        .WriteTo.Console()
        .WriteTo.File(
            Path.Combine(logsRootPath, "log-.txt"),
            rollingInterval: RollingInterval.Day,
            retainedFileCountLimit: 30));

    builder.Services.AddApplication();
    builder.Services.AddInfrastructure(builder.Configuration);

    builder.Services.AddLocalization(options => options.ResourcesPath = "Resources");

    var supportedCultures = new[] { "en", "bn" };
    var localizationOptions = new RequestLocalizationOptions()
        .SetDefaultCulture("en")
        .AddSupportedCultures(supportedCultures)
        .AddSupportedUICultures(supportedCultures);
    localizationOptions.RequestCultureProviders.Clear();
    builder.Services.AddSingleton(localizationOptions);

    builder.Services.AddControllers();

    // Real-time ticket/seat/template updates. Browsers cannot set an Authorization header on a
    // WebSocket upgrade, so the hub accepts the access token from the query string -- for the hub
    // path only, never for ordinary API routes.
    builder.Services.AddSignalR();
    builder.Services.AddScoped<ITicketRealtimeNotifier, SignalRTicketNotifier>();
    builder.Services.PostConfigure<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme, options =>
    {
        var existing = options.Events ?? new JwtBearerEvents();
        var previous = existing.OnMessageReceived;
        existing.OnMessageReceived = async context =>
        {
            if (previous is not null) await previous(context);
            var token = context.Request.Query["access_token"];
            if (!string.IsNullOrEmpty(token) && context.HttpContext.Request.Path.StartsWithSegments("/hubs"))
                context.Token = token;
        };
        options.Events = existing;
    });
    builder.Services.AddEndpointsApiExplorer();
    builder.Services.AddOpenApi("v1");

    builder.Services.AddApiVersioning(options =>
    {
        options.DefaultApiVersion = new ApiVersion(1, 0);
        options.AssumeDefaultVersionWhenUnspecified = true;
        options.ReportApiVersions = true;
    })
    .AddApiExplorer(options =>
    {
        options.GroupNameFormat = "'v'VVV";
        options.SubstituteApiVersionInUrl = true;
    });

    builder.Services.AddCors(options =>
    {
        options.AddPolicy("AllowConfiguredOrigins", policy =>
        {
            var allowedOrigins = builder.Configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? Array.Empty<string>();
            if (allowedOrigins.Length > 0)
            {
                policy.WithOrigins(allowedOrigins).AllowAnyHeader().AllowAnyMethod().AllowCredentials();
            }
            else
            {
                policy.AllowAnyOrigin().AllowAnyHeader().AllowAnyMethod();
            }
        });
    });

    foreach (Permission permission in Enum.GetValues(typeof(Permission)))
    {
        builder.Services.AddAuthorization(options =>
        {
            options.AddPolicy($"Permission:{permission}", policy => policy.Requirements.Add(new PermissionRequirement(permission)));
        });
    }

    builder.Services.AddScoped<IAuthorizationHandler, PermissionAuthorizationHandler>();

    var app = builder.Build();

    app.UseRequestLocalization(app.Services.GetRequiredService<RequestLocalizationOptions>());
    app.UseSerilogRequestLogging();
    app.UseMiddleware<GlobalExceptionMiddleware>();

    // CORS must run before anything that can short-circuit or fail the request
    // (rate limiting, security headers, the runtime error logger, graceful
    // shutdown) so that every response -- including 429s, 503s and error
    // responses -- carries the Access-Control-Allow-Origin headers the
    // frontends need. Applying CORS after those middlewares meant their
    // responses had no CORS headers at all, which browsers report as a CORS
    // failure even though the real cause is an unrelated backend error.
    app.UseCors("AllowConfiguredOrigins");

    app.UseMiddleware<RateLimitMiddleware>();
    app.UseMiddleware<SecurityHeadersMiddleware>();
    app.UseRuntimeErrorLogger();
    app.UseGracefulShutdown();

    // if (app.Environment.IsDevelopment())
    // {
    //     app.MapOpenApi();
    //     app.MapScalarApiReference(options =>
    //     {
    //         options.Title = "Bus Ticketing System API";
    //         options.Theme = ScalarTheme.BluePlanet;
    //     });
    // }
    // else
    // {
    //     app.UseHttpsRedirection();
    // }

    app.MapOpenApi();
    app.MapScalarApiReference(options =>
    {
        options.Title = "Bus Ticketing System API";
        options.Theme = ScalarTheme.BluePlanet;
    });

    if (!app.Environment.IsDevelopment())
    {
        app.UseHttpsRedirection();
    }
    
    app.UseAuthentication();
    app.UseAuthorization();

    app.MapControllers();
    app.MapHub<TicketHub>("/hubs/tickets");

    app.MapHealthChecks("/health/live", new HealthCheckOptions
    {
        Predicate = _ => false,
        ResponseWriter = UIResponseWriter.WriteHealthCheckUIResponse
    });

    app.MapHealthChecks("/health/ready", new HealthCheckOptions
    {
        Predicate = check => check.Tags.Contains("ready"),
        ResponseWriter = UIResponseWriter.WriteHealthCheckUIResponse
    });

    if (builder.Configuration.GetValue("SeedData:Enabled", true))
    {
        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();
        var seedLogger = scope.ServiceProvider.GetRequiredService<ILogger<Program>>();
        DataSeeder.SeedAsync(db, hasher, seedLogger).GetAwaiter().GetResult();
    }

    Log.Information("Bus Ticketing System API starting up");
    app.Run();
}
catch (Exception ex)
{
    Log.Fatal(ex, "Application terminated unexpectedly");
    if (customLogger != null)
    {
        await customLogger.LogRuntimeErrorAsync("Application terminated unexpectedly during startup", ex);
    }
}
finally
{
    Log.CloseAndFlush();
}

/// <summary>Partial Program class so WebApplicationFactory&lt;Program&gt; can be used from integration tests.</summary>
public partial class Program { }
