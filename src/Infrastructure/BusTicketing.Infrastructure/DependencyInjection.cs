using System.Text;
using BusTicketing.Application.Common.Interfaces;
using BusTicketing.Application.Common.Models;
using BusTicketing.Domain.Enums;
using BusTicketing.Infrastructure.Persistence;
using BusTicketing.Infrastructure.Persistence.Providers;
using BusTicketing.Infrastructure.Services;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Authorization;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.IdentityModel.Tokens;

namespace BusTicketing.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddInfrastructure(this IServiceCollection services, IConfiguration configuration)
    {
        services.Configure<JwtSettings>(configuration.GetSection(JwtSettings.SectionName));
        services.Configure<EmailSettings>(configuration.GetSection(EmailSettings.SectionName));
        services.Configure<SmsSettings>(configuration.GetSection(SmsSettings.SectionName));
        services.Configure<PaymentGatewaySettings>(configuration.GetSection(PaymentGatewaySettings.SectionName));

        services.AddScoped<AuditableEntityInterceptor>();
        services.AddSingleton<QueryLoggingInterceptor>();

        // WebApplicationFactory applies its configuration overrides after Program has already built
        // the service collection, so the test switch must be read when the DbContext is first
        // resolved (from the final IConfiguration), not eagerly here.
        services.AddDbContext<ApplicationDbContext>((sp, options) =>
        {
            var runtimeConfiguration = sp.GetRequiredService<IConfiguration>();
            if (runtimeConfiguration.GetValue<string>("Database:Testing") == "true")
            {
                var testingDatabaseName = runtimeConfiguration.GetValue("Database:TestingDatabaseName", "BusTicketingTesting");
                // The in-memory provider has no transactions; sale handlers open them for real providers.
                options.UseInMemoryDatabase(testingDatabaseName)
                    .ConfigureWarnings(w => w.Ignore(Microsoft.EntityFrameworkCore.Diagnostics.InMemoryEventId.TransactionIgnoredWarning));
            }
            else
            {
                options.UseConfiguredProvider(runtimeConfiguration);
            }
            options.AddInterceptors(sp.GetRequiredService<AuditableEntityInterceptor>());
            options.AddInterceptors(sp.GetRequiredService<QueryLoggingInterceptor>());
        });

        services.AddScoped<IApplicationDbContext>(sp => sp.GetRequiredService<ApplicationDbContext>());

        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentUserService, CurrentUserService>();
        services.AddSingleton<IDateTimeProvider, DateTimeProvider>();
        services.AddSingleton<IPasswordHasher, Pbkdf2PasswordHasher>();
        services.AddScoped<IJwtTokenService, JwtTokenService>();
        services.AddScoped<IAuditLogService, AuditLogService>();
        services.AddScoped<IQrCodeService, QrCodeService>();
        services.AddScoped<IEmailService, SmtpEmailService>();
        services.AddScoped<ISmsService, SmsService>();
        services.AddScoped<IPaymentGatewayService, PaymentGatewayService>();
        services.AddScoped<IPrintTicketService, PrintTicketService>();

        services.AddHttpClient("SmsGateway");
        services.AddHttpClient("BkashGateway")
            .ConfigureHttpClient(c =>
            {
                c.DefaultRequestHeaders.Add("Accept", "application/json");
                c.DefaultRequestHeaders.Add("Content-Type", "application/json");
            });
        services.AddHttpClient("NagadGateway")
            .ConfigureHttpClient(c =>
            {
                c.DefaultRequestHeaders.Add("Accept", "application/json");
                c.DefaultRequestHeaders.Add("Content-Type", "application/json");
            });
        services.AddHttpClient("CardGateway")
            .ConfigureHttpClient(c =>
            {
                c.DefaultRequestHeaders.Add("Accept", "application/json");
                c.DefaultRequestHeaders.Add("Content-Type", "application/json");
            });

        services.AddAuthentication(options =>
        {
            options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
            options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
        })
        .AddJwtBearer();

        // Validation parameters are bound from the final IOptions<JwtSettings> when the scheme is first
        // used (not while services are being registered) so that the signing key used to issue tokens and
        // the key used to validate them can never diverge, whatever configuration source supplies them.
        services.AddOptions<JwtBearerOptions>(JwtBearerDefaults.AuthenticationScheme)
            .Configure<Microsoft.Extensions.Options.IOptions<JwtSettings>>((options, jwt) =>
            {
                var settings = jwt.Value;
                options.RequireHttpsMetadata = true;
                options.SaveToken = true;
                options.TokenValidationParameters = new TokenValidationParameters
                {
                    ValidateIssuer = true,
                    ValidIssuer = settings.Issuer,
                    ValidateAudience = true,
                    ValidAudience = settings.Audience,
                    ValidateIssuerSigningKey = true,
                    IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(settings.Secret)),
                    ValidateLifetime = true,
                    ClockSkew = TimeSpan.FromSeconds(30)
                };
            });

        services.AddAuthorizationBuilder()
            .AddPolicy("AdminOnly", policy => policy.RequireRole(Domain.Enums.SystemRoles.Admin))
            .AddPolicy("BoothStaffOrAdmin", policy => policy.RequireRole(Domain.Enums.SystemRoles.Admin, Domain.Enums.SystemRoles.BoothStaff));

        services.AddHealthChecks()
            .AddDbContextCheck<ApplicationDbContext>("database", tags: new[] { "ready" });

        return services;
    }
}
