using BusTicketing.Application.Features.Booking;
using BusTicketing.Domain.Entities;
using BusTicketing.Domain.Enums;

namespace BusTicketing.Application.Common.Interfaces;

/// <summary>Read-only accessor for the caller's identity, populated from the validated JWT by an ASP.NET Core middleware/service.</summary>
public interface ICurrentUserService
{
    Guid? UserId { get; }
    string? Username { get; }
    string? Role { get; }
    bool IsAuthenticated { get; }
    bool IsInRole(string role);
}

/// <summary>Testable wrapper over DateTimeOffset.UtcNow.</summary>
public interface IDateTimeProvider
{
    DateTimeOffset UtcNow { get; }
}

/// <summary>Hashing abstraction so Application code never touches a concrete crypto library directly.</summary>
public interface IPasswordHasher
{
    string Hash(string password);
    bool Verify(string password, string passwordHash);
}

public record JwtTokenResult(string AccessToken, DateTimeOffset AccessTokenExpiresAtUtc);

/// <summary>Issues and validates JWT access tokens. Refresh-token persistence is handled separately via the User aggregate.</summary>
public interface IJwtTokenService
{
    JwtTokenResult GenerateAccessToken(User user);
    string GenerateRefreshToken();
}

/// <summary>Structured audit trail writer, independent of Serilog request logging (that captures HTTP traffic; this captures business-meaningful actions).</summary>
public interface IAuditLogService
{
    Task LogAsync(string action, string entityName, string entityId, string? details = null, CancellationToken cancellationToken = default);
}

/// <summary>Generates QR code images for tickets and other verifiable entities.</summary>
public interface IQrCodeService
{
    Task<byte[]> GeneratePngAsync(string payload, CancellationToken cancellationToken = default);
}

/// <summary>Sends transactional emails such as booking confirmations.</summary>
public interface IEmailService
{
    Task SendBookingConfirmationAsync(string toEmail, string passengerName, string ticketNumber, string routeName, string busNumber, DateOnly travelDate, TimeOnly departureTime, string seatNumber, decimal fareAmount, CancellationToken cancellationToken = default);
}

/// <summary>Sends transactional SMS such as booking confirmations and payment alerts.</summary>
public interface ISmsService
{
    Task SendBookingConfirmationAsync(string toPhoneNumber, string passengerName, string ticketNumber, string routeName, string busNumber, DateOnly travelDate, TimeOnly departureTime, string seatNumber, decimal fareAmount, CancellationToken cancellationToken = default);
    Task SendPaymentConfirmationAsync(string toPhoneNumber, string passengerName, string ticketNumber, decimal amount, PaymentMethod method, string transactionRef, CancellationToken cancellationToken = default);
    Task SendPaymentFailureAsync(string toPhoneNumber, string passengerName, string ticketNumber, string reason, CancellationToken cancellationToken = default);
}

/// <summary>Generates printable HTML for tickets.</summary>
public interface IPrintTicketService
{
    /// <summary>
    /// Renders a ticket. With a <paramref name="template"/> the booking data is drawn onto the bus's own
    /// uploaded design; without one the system-generated design is used. <paramref name="autoPrint"/>
    /// controls whether the page opens the print dialog (off when embedding a preview).
    /// </summary>
    Task<string> GenerateHtmlAsync(
        PrintTicketDto ticket,
        Features.Buses.TicketTemplateRenderModel? template = null,
        bool autoPrint = true,
        CancellationToken cancellationToken = default);
}
