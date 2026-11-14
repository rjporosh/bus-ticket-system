using System.Security.Claims;
using BusTicketing.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.SignalR;

namespace BusTicketing.Api.Hubs;

/// <summary>
/// Real-time channel for seat maps, ticket lists and ticket designs.
///
/// Groups:
///   staff                    Admin + BoothStaff: full ticket payloads (contains passenger data)
///   seller:{username}        the account that sold the ticket (so a customer sees their own bookings update)
///   trip:{scheduleId}:{date} anyone viewing a seat map: PII-free seat status only
/// </summary>
[Authorize]
public class TicketHub : Hub
{
    public static class Events
    {
        public const string SeatStatusChanged = "seatStatusChanged";
        public const string TicketSold = "ticketSold";
        public const string TicketCancelled = "ticketCancelled";
        public const string TicketTemplateChanged = "ticketTemplateChanged";
    }

    public static string StaffGroup => "staff";
    public static string SellerGroup(string username) => $"seller:{username.Trim().ToLowerInvariant()}";
    public static string TripGroup(Guid scheduleId, DateOnly travelDate) => $"trip:{scheduleId}:{travelDate:yyyy-MM-dd}";

    public override async Task OnConnectedAsync()
    {
        var user = Context.User;
        var username = user?.FindFirstValue(ClaimTypes.Name);
        if (!string.IsNullOrWhiteSpace(username))
            await Groups.AddToGroupAsync(Context.ConnectionId, SellerGroup(username));

        if (user is not null && (user.IsInRole(SystemRoles.Admin) || user.IsInRole(SystemRoles.BoothStaff)))
            await Groups.AddToGroupAsync(Context.ConnectionId, StaffGroup);

        await base.OnConnectedAsync();
    }

    /// <summary>Starts receiving seat updates for one trip. Safe to call repeatedly.</summary>
    public Task JoinTrip(Guid scheduleId, DateOnly travelDate)
        => Groups.AddToGroupAsync(Context.ConnectionId, TripGroup(scheduleId, travelDate));

    public Task LeaveTrip(Guid scheduleId, DateOnly travelDate)
        => Groups.RemoveFromGroupAsync(Context.ConnectionId, TripGroup(scheduleId, travelDate));
}
