using System.Text.Json;

namespace BusTicketing.Application.Features.Buses;

/// <summary>
/// One booking field placed on a ticket design. X/Y are percentages of the template width/height
/// (top-left of the text box), FontSize is a percentage of the template width, so the layout is
/// resolution-independent and survives re-scans at a different DPI.
/// </summary>
public record TicketFieldPlacement(
    string Key,
    double X,
    double Y,
    double FontSize = 2.4,
    string Color = "#111111",
    bool Bold = false,
    bool Visible = true);

public static class TicketLayout
{
    public const string TicketNumber = "ticketNumber";
    public const string Passenger = "passengerName";
    public const string Mobile = "mobileNumber";
    public const string Route = "route";
    public const string Bus = "bus";
    public const string Seat = "seat";
    public const string TravelDate = "travelDate";
    public const string Departure = "departure";
    public const string Fare = "fare";
    public const string Status = "status";
    public const string Qr = "qr";

    public static readonly IReadOnlyList<string> AllowedKeys = new[]
    {
        TicketNumber, Passenger, Mobile, Route, Bus, Seat, TravelDate, Departure, Fare, Status, Qr
    };

    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web);

    /// <summary>Reasonable starting positions an admin then drags into place over their own design.</summary>
    public static IReadOnlyList<TicketFieldPlacement> Default { get; } = new[]
    {
        new TicketFieldPlacement(TicketNumber, 6, 8, 2.8, "#111111", true),
        new TicketFieldPlacement(Passenger, 6, 26),
        new TicketFieldPlacement(Mobile, 6, 34),
        new TicketFieldPlacement(Route, 6, 44),
        new TicketFieldPlacement(Bus, 6, 52),
        new TicketFieldPlacement(Seat, 6, 60, 3.2, "#111111", true),
        new TicketFieldPlacement(TravelDate, 6, 70),
        new TicketFieldPlacement(Departure, 36, 70),
        new TicketFieldPlacement(Fare, 6, 82, 3.2, "#111111", true),
        new TicketFieldPlacement(Status, 36, 82),
        new TicketFieldPlacement(Qr, 76, 30, 14)
    };

    public static string Serialize(IEnumerable<TicketFieldPlacement> placements) => JsonSerializer.Serialize(placements, Json);

    /// <summary>Parses a stored layout, falling back to <see cref="Default"/> when absent or unreadable.</summary>
    public static IReadOnlyList<TicketFieldPlacement> ParseOrDefault(string? json)
        => TryParse(json, out var placements, out _) && placements.Count > 0 ? placements : Default;

    public static bool TryParse(string? json, out IReadOnlyList<TicketFieldPlacement> placements, out string? error)
    {
        placements = Array.Empty<TicketFieldPlacement>();
        error = null;
        if (string.IsNullOrWhiteSpace(json)) return true;

        try
        {
            var parsed = JsonSerializer.Deserialize<List<TicketFieldPlacement>>(json, Json);
            if (parsed is null) { error = "Layout must be a JSON array."; return false; }

            foreach (var p in parsed)
            {
                if (!AllowedKeys.Contains(p.Key)) { error = $"Unknown field \"{p.Key}\"."; return false; }
                if (p.X is < 0 or > 100 || p.Y is < 0 or > 100) { error = $"Field \"{p.Key}\" is outside the ticket (X and Y must be 0-100)."; return false; }
                if (p.FontSize is < 0.5 or > 30) { error = $"Field \"{p.Key}\" has an invalid font size."; return false; }
                if (!System.Text.RegularExpressions.Regex.IsMatch(p.Color ?? "", "^#[0-9a-fA-F]{3,8}$")) { error = $"Field \"{p.Key}\" has an invalid colour."; return false; }
            }

            if (parsed.Select(p => p.Key).Distinct().Count() != parsed.Count) { error = "Each field may appear only once."; return false; }
            placements = parsed;
            return true;
        }
        catch (JsonException)
        {
            error = "Layout is not valid JSON.";
            return false;
        }
    }
}

/// <summary>Everything the renderer needs to draw a ticket onto a bus's own design.</summary>
public record TicketTemplateRenderModel(
    string ImageDataUri,
    IReadOnlyList<TicketFieldPlacement> Fields);
