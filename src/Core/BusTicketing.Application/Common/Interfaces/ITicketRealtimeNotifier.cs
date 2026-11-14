using BusTicketing.Application.Features.Booking;

namespace BusTicketing.Application.Common.Interfaces;

/// <summary>
/// Pushes ticket and seat changes to every connected client the moment they are committed.
/// Implemented in the API layer on top of SignalR so the Application layer stays transport-agnostic.
/// Implementations must never throw: a failed push must not fail a sale that is already committed.
/// </summary>
public interface ITicketRealtimeNotifier
{
    Task TicketSoldAsync(IReadOnlyCollection<TicketDto> tickets, Guid busId, CancellationToken cancellationToken = default);

    Task TicketCancelledAsync(TicketDto ticket, Guid busId, CancellationToken cancellationToken = default);

    /// <summary>A bus's ticket design was set, changed or removed; open ticket views must re-render.</summary>
    Task TicketTemplateChangedAsync(Guid busId, int revision, bool hasTemplate, CancellationToken cancellationToken = default);
}
