using BusTicketing.Application.Common.Interfaces;
using BusTicketing.Application.Features.Booking;
using Microsoft.AspNetCore.SignalR;

namespace BusTicketing.Api.Hubs;

/// <summary>Payload sent to everyone watching a seat map. Deliberately contains no passenger data.</summary>
public record SeatStatusChangedEvent(Guid ScheduleId, DateOnly TravelDate, Guid SeatId, string SeatNumber, bool IsSold, DateTimeOffset At);

public record TicketTemplateChangedEvent(Guid BusId, int Revision, bool HasTemplate);

public class SignalRTicketNotifier : ITicketRealtimeNotifier
{
    private readonly IHubContext<TicketHub> _hub;
    private readonly ILogger<SignalRTicketNotifier> _logger;

    public SignalRTicketNotifier(IHubContext<TicketHub> hub, ILogger<SignalRTicketNotifier> logger)
        => (_hub, _logger) = (hub, logger);

    public Task TicketSoldAsync(IReadOnlyCollection<TicketDto> tickets, Guid busId, CancellationToken cancellationToken = default)
        => PublishAsync(tickets, TicketHub.Events.TicketSold, isSold: true, cancellationToken);

    public Task TicketCancelledAsync(TicketDto ticket, Guid busId, CancellationToken cancellationToken = default)
        => PublishAsync(new[] { ticket }, TicketHub.Events.TicketCancelled, isSold: false, cancellationToken);

    public async Task TicketTemplateChangedAsync(Guid busId, int revision, bool hasTemplate, CancellationToken cancellationToken = default)
    {
        try
        {
            await _hub.Clients.All.SendAsync(TicketHub.Events.TicketTemplateChanged,
                new TicketTemplateChangedEvent(busId, revision, hasTemplate), CancellationToken.None);
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not broadcast ticket template change for bus {BusId}", busId);
        }
    }

    private async Task PublishAsync(IEnumerable<TicketDto> tickets, string ticketEvent, bool isSold, CancellationToken cancellationToken)
    {
        // The sale is already committed. A transport failure must never turn it into an error for the
        // person who paid, so failures are logged and swallowed. CancellationToken.None keeps a client
        // that disconnects right after submitting from dropping the broadcast to everyone else.
        try
        {
            foreach (var ticket in tickets)
            {
                var seat = new SeatStatusChangedEvent(ticket.ScheduleId, ticket.TravelDate, ticket.SeatId, ticket.SeatNumber, isSold, DateTimeOffset.UtcNow);

                await _hub.Clients.Group(TicketHub.TripGroup(ticket.ScheduleId, ticket.TravelDate))
                    .SendAsync(TicketHub.Events.SeatStatusChanged, seat, CancellationToken.None);

                await _hub.Clients.Groups(TicketHub.StaffGroup, TicketHub.SellerGroup(ticket.SoldByUsername))
                    .SendAsync(ticketEvent, ticket, CancellationToken.None);
            }
        }
        catch (Exception ex)
        {
            _logger.LogWarning(ex, "Could not broadcast {Event} to SignalR clients", ticketEvent);
        }
    }
}
