using System.Linq;
using BusTicketing.Application.Common.Interfaces;
using BusTicketing.Application.Common.Models;
using BusTicketing.Domain.Entities;
using BusTicketing.Domain.Enums;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace BusTicketing.Application.Features.Booking;

public record GetAvailableSeatsQuery(Guid ScheduleId, DateOnly TravelDate) : IRequest<Result<List<SeatAvailabilityDto>>>;

public class GetAvailableSeatsQueryHandler : IRequestHandler<GetAvailableSeatsQuery, Result<List<SeatAvailabilityDto>>>
{
    private readonly IApplicationDbContext _db;
    public GetAvailableSeatsQueryHandler(IApplicationDbContext db) => _db = db;

    public async Task<Result<List<SeatAvailabilityDto>>> Handle(GetAvailableSeatsQuery request, CancellationToken cancellationToken)
    {
        var schedule = await _db.Schedules.FirstOrDefaultAsync(s => s.Id == request.ScheduleId, cancellationToken);
        if (schedule is null)
            return Result.Failure<List<SeatAvailabilityDto>>(Error.NotFound("Schedule was not found."));

        var layout = await _db.SeatLayouts
            .Include(l => l.Seats)
            .FirstOrDefaultAsync(l => l.BusId == schedule.BusId, cancellationToken);
        if (layout is null)
            return Result.Failure<List<SeatAvailabilityDto>>(Error.NotFound("This bus has no seat layout configured."));

        var soldTickets = await _db.Tickets
            .Where(t => t.ScheduleId == request.ScheduleId && t.TravelDate == request.TravelDate && t.Status == TicketStatus.Sold)
            .Select(t => new { t.SeatId, t.PassengerName, t.Gender, t.Age })
            .ToListAsync(cancellationToken);

        var soldMap = soldTickets.ToDictionary(t => t.SeatId, t => (t.PassengerName, t.Gender, t.Age));

        var seats = layout.Seats
            .OrderBy(s => s.RowLabel).ThenBy(s => s.ColumnNumber)
            .ToList();

        var result = new List<SeatAvailabilityDto>();

        if (layout.LayoutType == LayoutType.RealBus && !string.IsNullOrWhiteSpace(layout.LayoutConfigJson))
        {
            MapRealBusSeats(seats, layout.LayoutConfigJson, layout.Columns, soldMap, result);
        }
        else
        {
            foreach (var seat in seats)
            {
                var isSold = soldMap.TryGetValue(seat.Id, out var soldInfo);
                var rowVisual = seat.RowLabel[0] - 'A' + 1;
                result.Add(new SeatAvailabilityDto(seat.Id, seat.SeatNumber, seat.RowLabel, seat.ColumnNumber, seat.Class, seat.IsActive, isSold, false, rowVisual, seat.ColumnNumber, soldInfo.PassengerName, soldInfo.Gender, soldInfo.Age));
            }
        }

        return Result.Success(result);
    }

    private static void MapRealBusSeats(IList<Seat> seats, string layoutConfigJson, int columns, Dictionary<Guid, (string PassengerName, string? Gender, int? Age)> soldMap, List<SeatAvailabilityDto> result)
    {
        var config = System.Text.Json.JsonSerializer.Deserialize<RealBusConfig>(layoutConfigJson) ?? new RealBusConfig();
        var rowSeats = config.SeatsPerRow ?? new List<RowSeatGroup>();
        var totalRows = seats.Max(s => s.RowLabel[0] - 'A') + 1;
        var defaultLeft = (columns + 1) / 2;
        var defaultRight = columns / 2;
        var driverInFirstRow = config.DriverSeat && seats.Any(s => s.RowLabel == "A" && s.IsDriver);
        var maxVisualWidth = Enumerable.Range(0, totalRows)
            .Select(rowIdx => GetRowWidth(rowIdx, totalRows, rowSeats, config, defaultLeft, defaultRight))
            .DefaultIfEmpty(1)
            .Max();

        string? currentRowLabel = null;
        int seatIndexInRow = 0;
        int rearAisleIndex = 0;
        var rearAisleSeatIds = config.RearAisleSeatIds?.ToHashSet() ?? new HashSet<Guid>();
        var hasExplicitRearAisleIds = rearAisleSeatIds.Count > 0;
        int leftCount = defaultLeft;
        int aisleGap = config.AisleGap;
        int rowOffset = 0;

        foreach (var seat in seats)
        {
            if (seat.RowLabel != currentRowLabel)
            {
                currentRowLabel = seat.RowLabel;
                seatIndexInRow = 0;
                rearAisleIndex = 0;
                var rowIdx = seat.RowLabel[0] - 'A';
                var row = rowSeats.Count > rowIdx ? rowSeats[rowIdx] : new RowSeatGroup { Left = defaultLeft, Right = defaultRight };
                if (rowIdx == totalRows - 1 && config.LastRowConfig != null)
                    row = config.LastRowConfig;

                leftCount = row.Left;
                aisleGap = Math.Max(config.AisleGap, rowIdx == totalRows - 1 ? config.RearAisleSeats : 0);
                var rowWidth = row.Left + aisleGap + row.Right;
                rowOffset = Math.Max(0, (maxVisualWidth - rowWidth) / 2);
            }

            if (seat.IsDriver)
            {
                result.Add(new SeatAvailabilityDto(seat.Id, seat.SeatNumber, seat.RowLabel, seat.ColumnNumber, seat.Class, seat.IsActive, false, true, 1, maxVisualWidth));
            }
            else
            {
                var rearAisleCount = seat.RowLabel[0] - 'A' == totalRows - 1 ? config.RearAisleSeats : 0;
                var isRearAisleSeat = hasExplicitRearAisleIds && rearAisleSeatIds.Contains(seat.Id);
                var visualCol = isRearAisleSeat
                    ? rowOffset + leftCount + rearAisleIndex + 1
                    : rowOffset + (seatIndexInRow < leftCount
                        ? seatIndexInRow + 1
                        : !hasExplicitRearAisleIds && seatIndexInRow < leftCount + rearAisleCount
                            ? leftCount + (seatIndexInRow - leftCount) + 1
                            : leftCount + aisleGap + (seatIndexInRow - leftCount - (!hasExplicitRearAisleIds ? rearAisleCount : 0)) + 1);
                if (isRearAisleSeat) rearAisleIndex++;
                else seatIndexInRow++;
                var rowVisual = seat.RowLabel == "A" && driverInFirstRow
                    ? 2
                    : seat.RowLabel[0] - 'A' + 1 + (driverInFirstRow ? 1 : 0);
                var isSold = soldMap.TryGetValue(seat.Id, out var soldInfo);
                result.Add(new SeatAvailabilityDto(seat.Id, seat.SeatNumber, seat.RowLabel, seat.ColumnNumber, seat.Class, seat.IsActive, isSold, false, rowVisual, visualCol, soldInfo.PassengerName, soldInfo.Gender, soldInfo.Age));
            }
        }
    }

    private static int GetRowWidth(int rowIdx, int totalRows, IReadOnlyList<RowSeatGroup> rowSeats, RealBusConfig config, int defaultLeft, int defaultRight)
    {
        var row = rowIdx == totalRows - 1 && config.LastRowConfig != null
            ? config.LastRowConfig
            : rowSeats.Count > rowIdx ? rowSeats[rowIdx] : new RowSeatGroup { Left = defaultLeft, Right = defaultRight };
        var aisleWidth = Math.Max(config.AisleGap, rowIdx == totalRows - 1 ? config.RearAisleSeats : 0);
        return row.Left + aisleWidth + row.Right;
    }

}
