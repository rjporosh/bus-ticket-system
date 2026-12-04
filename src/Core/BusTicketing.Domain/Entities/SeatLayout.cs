using BusTicketing.Domain.Common;
using BusTicketing.Domain.Enums;
using BusTicketing.Domain.Exceptions;

namespace BusTicketing.Domain.Entities;

/// <summary>
/// The physical seat grid for a bus (e.g. 6 rows x 4 columns = 24 seats).
/// This is a template: it is not per-trip. Per-trip availability is derived
/// by the (out-of-phase) Booking module against this layout.
/// </summary>
public class SeatLayout : BaseEntity
{
    public Guid BusId { get; private set; }
    public int Rows { get; private set; }
    public int Columns { get; private set; }
    public LayoutType LayoutType { get; private set; } = LayoutType.StandardGrid;
    public string? LayoutConfigJson { get; private set; }

    private readonly List<Seat> _seats = new();
    public IReadOnlyCollection<Seat> Seats => _seats.AsReadOnly();

    private SeatLayout() { } // EF Core

    /// <summary>
    /// Generates a layout of Rows x Columns seats labelled A1..A{cols}, B1.. etc.,
    /// matching the row-letter/column-number convention used throughout the system.
    /// </summary>
    public static SeatLayout Generate(Guid busId, int rows, int columns, SeatClass defaultClass = SeatClass.Economy, LayoutType layoutType = LayoutType.StandardGrid, string? layoutConfigJson = null)
    {
        if (rows <= 0 || rows > 26)
            throw new DomainException("Rows must be between 1 and 26.");
        if (columns <= 0)
            throw new DomainException("Columns must be greater than zero.");

        var layout = new SeatLayout
        {
            BusId = busId,
            Rows = rows,
            Columns = columns,
            LayoutType = layoutType,
            LayoutConfigJson = layoutConfigJson
        };

        if (layoutType == LayoutType.RealBus && !string.IsNullOrWhiteSpace(layoutConfigJson))
        {
            GenerateRealBusLayout(layout, rows, columns, defaultClass, layoutConfigJson);
        }
        else
        {
            GenerateStandardGrid(layout, rows, columns, defaultClass);
        }

        return layout;
    }

    private static void GenerateStandardGrid(SeatLayout layout, int rows, int columns, SeatClass defaultClass)
    {
        for (var r = 0; r < rows; r++)
        {
            var rowLabel = (char)('A' + r);
            for (var c = 1; c <= columns; c++)
            {
                layout._seats.Add(Seat.Create(layout.Id, $"{rowLabel}{c}", rowLabel.ToString(), c, defaultClass));
            }
        }
    }

    private static void GenerateRealBusLayout(SeatLayout layout, int rows, int columns, SeatClass defaultClass, string configJson)
    {
        // Default real-bus config: driver seat front-left, then split evenly
        // left/right of the aisle, with an aisle gap of 1.
        var config = System.Text.Json.JsonSerializer.Deserialize<RealBusConfig>(configJson) ?? new RealBusConfig();
        config.RearAisleSeatIds ??= new List<Guid>();

        // Default left/right split when the caller didn't provide an explicit
        // per-row breakdown: derive it from 'columns' (the actual number of
        // seats per normal row), not a hardcoded constant. E.g. columns=4 ->
        // 2 left + 2 right; columns=5 -> 3 left + 2 right.
        var defaultLeft = (columns + 1) / 2;
        var defaultRight = columns / 2;

        for (var r = 0; r < rows; r++)
        {
            var rowLabel = (char)('A' + r);
            var seatIndex = 1;

            if (r == 0 && config.DriverSeat)
            {
                // The driver is a visual position, never a passenger seat number.
                layout._seats.Add(Seat.Create(layout.Id, "DRIVER", rowLabel.ToString(), 0, defaultClass, true));
            }

            var leftSeats = r == rows - 1 && config.LastRowConfig != null
                ? config.LastRowConfig.Left
                : (config.SeatsPerRow != null && config.SeatsPerRow.Count > r ? config.SeatsPerRow[r].Left : defaultLeft);
            var rightSeats = r == rows - 1 && config.LastRowConfig != null
                ? config.LastRowConfig.Right
                : (config.SeatsPerRow != null && config.SeatsPerRow.Count > r ? config.SeatsPerRow[r].Right : defaultRight);
            var rearAisleSeats = r == rows - 1 ? config.RearAisleSeats : 0;
            if (rearAisleSeats is < 0 or > 2)
                throw new DomainException("Rear aisle seats in the last row must be between 0 and 2.");

            for (var s = 0; s < leftSeats; s++)
            {
                layout._seats.Add(Seat.Create(layout.Id, $"{rowLabel}{seatIndex}", rowLabel.ToString(), seatIndex, defaultClass));
                seatIndex++;
            }

            // Optional real passenger seats occupy the middle aisle gap of the
            // FINAL passenger row only. They are generated before the right-hand
            // group so their persisted order and visual coordinates stay aligned.
            // They are never appended as a new row and never affect earlier rows.
            for (var s = 0; s < rearAisleSeats; s++)
            {
                var rearSeat = Seat.Create(layout.Id, $"{rowLabel}{seatIndex}", rowLabel.ToString(), seatIndex, defaultClass);
                layout._seats.Add(rearSeat);
                config.RearAisleSeatIds.Add(rearSeat.Id);
                seatIndex++;
            }

            // Ordinary aisle spacing consumes no seat number.
            for (var s = 0; s < rightSeats; s++)
            {
                layout._seats.Add(Seat.Create(layout.Id, $"{rowLabel}{seatIndex}", rowLabel.ToString(), seatIndex, defaultClass));
                seatIndex++;
            }
        }

        layout.LayoutConfigJson = System.Text.Json.JsonSerializer.Serialize(config);
    }

    public IReadOnlyList<Seat> UpdateRealBusConfig(string configJson)
    {
        if (LayoutType != BusTicketing.Domain.Enums.LayoutType.RealBus)
            throw new DomainException("Only RealBus layouts support aisle-seat configuration updates.");

        RealBusConfig config;
        try
        {
            config = System.Text.Json.JsonSerializer.Deserialize<RealBusConfig>(configJson)
                ?? throw new DomainException("Invalid RealBus layout configuration.");
        }
        catch (System.Text.Json.JsonException)
        {
            throw new DomainException("RealBus layout configuration must be valid JSON.");
        }

        if (config.RearAisleSeats is < 0 or > 2)
            throw new DomainException("Rear aisle seats in the last row must be between 0 and 2.");
        if (config.AisleGap is < 0 or > 3)
            throw new DomainException("Aisle gap must be between 0 and 3.");
        if (config.SeatsPerRow?.Any(row => row.Left is < 0 or > 10 || row.Right is < 0 or > 10) == true
            || (config.LastRowConfig is not null && (config.LastRowConfig.Left is < 0 or > 10 || config.LastRowConfig.Right is < 0 or > 10)))
            throw new DomainException("Each left/right seat group must be between 0 and 10.");

        var existingConfig = string.IsNullOrWhiteSpace(LayoutConfigJson)
            ? new RealBusConfig()
            : System.Text.Json.JsonSerializer.Deserialize<RealBusConfig>(LayoutConfigJson) ?? new RealBusConfig();
        config.RearAisleSeatIds ??= existingConfig.RearAisleSeatIds ?? new List<Guid>();

        var lastRow = ((char)('A' + Rows - 1)).ToString();
        var lastRowPassengers = _seats.Where(s => s.RowLabel == lastRow && !s.IsDriver)
            .OrderBy(s => s.ColumnNumber).ToList();
        var lastConfig = config.LastRowConfig
            ?? (config.SeatsPerRow != null && config.SeatsPerRow.Count >= Rows ? config.SeatsPerRow[Rows - 1] : null);
        var defaultLeft = (Columns + 1) / 2;
        var defaultRight = Columns / 2;
        var leftSeatCount = lastConfig?.Left ?? defaultLeft;
        var desiredCount = leftSeatCount + (lastConfig?.Right ?? defaultRight) + config.RearAisleSeats;
        if (config.RearAisleSeatIds.Count == 0 && existingConfig.RearAisleSeats > 0)
        {
            config.RearAisleSeatIds.AddRange(lastRowPassengers.Skip(leftSeatCount)
                .Take(existingConfig.RearAisleSeats).Select(seat => seat.Id));
        }

        if (desiredCount < lastRowPassengers.Count)
            throw new DomainException("Reducing the last-row seat count is not supported because existing seat and ticket history must be preserved. You can add aisle seats without removing existing seats.");

        var added = new List<Seat>();
        var nextColumn = lastRowPassengers.Count == 0 ? 1 : lastRowPassengers.Max(s => s.ColumnNumber) + 1;
        while (lastRowPassengers.Count + added.Count < desiredCount)
        {
            var column = nextColumn++;
            var seat = Seat.Create(Id, $"{lastRow}{column}", lastRow, column, SeatClass.Economy);
            _seats.Add(seat);
            added.Add(seat);
            config.RearAisleSeatIds.Add(seat.Id);
        }

        LayoutConfigJson = System.Text.Json.JsonSerializer.Serialize(config);
        return added;
    }
}

public class RealBusConfig
{
    public bool DriverSeat { get; set; } = true;
    public int AisleGap { get; set; } = 1;
    /// <summary>0-2 real passenger seats inserted inside the middle aisle gap of the final row only.</summary>
    public int RearAisleSeats { get; set; } = 0;
    /// <summary>Persistent identity of actual seats occupying the final-row aisle gap.</summary>
    public List<Guid> RearAisleSeatIds { get; set; } = new();
    public List<RowSeatGroup>? SeatsPerRow { get; set; }
    public RowSeatGroup? LastRowConfig { get; set; }
}

public class RowSeatGroup
{
    public int Left { get; set; } = 2;
    public int Right { get; set; } = 2;
}

/// <summary>A single seat within a bus's layout, e.g. "A1".</summary>
public class Seat : BaseEntity
{
    public Guid SeatLayoutId { get; private set; }
    public string SeatNumber { get; private set; } = default!;
    public string RowLabel { get; private set; } = default!;
    public int ColumnNumber { get; private set; }
    public SeatClass Class { get; private set; }
    public bool IsActive { get; private set; } = true;
    public bool IsDriver { get; private set; } = false;

    private Seat() { } // EF Core

    public static Seat Create(Guid seatLayoutId, string seatNumber, string rowLabel, int columnNumber, SeatClass seatClass, bool isDriver = false)
    {
        return new Seat
        {
            SeatLayoutId = seatLayoutId,
            SeatNumber = seatNumber,
            RowLabel = rowLabel,
            ColumnNumber = columnNumber,
            Class = seatClass,
            IsActive = true,
            IsDriver = isDriver
        };
    }

    public void SetOutOfService() => IsActive = false;
    public void SetInService() => IsActive = true;
    public void Reclassify(SeatClass seatClass) => Class = seatClass;
}
