using BusTicketing.Application.Common.Interfaces;
using BusTicketing.Application.Common.Models;
using BusTicketing.Application.Features.Booking;
using BusTicketing.Domain.Entities;
using BusTicketing.Domain.Enums;
using BusTicketing.Domain.Exceptions;
using FluentValidation;
using MediatR;
using Microsoft.EntityFrameworkCore;

namespace BusTicketing.Application.Features.Buses;

public record BusTicketTemplateDto(
    Guid BusId,
    bool HasTemplate,
    string? FileName,
    string? ContentType,
    int Revision,
    bool UsesDefaultLayout,
    IReadOnlyList<TicketFieldPlacement> Fields);

public record TicketTemplateImage(byte[] Data, string ContentType, int Revision);

public static class TicketTemplateMapping
{
    public static BusTicketTemplateDto ToDto(Guid busId, BusTicketTemplate? t) => t is null
        ? new BusTicketTemplateDto(busId, false, null, null, 0, true, TicketLayout.Default)
        : new BusTicketTemplateDto(busId, true, t.FileName, t.ContentType, t.Revision,
            string.IsNullOrWhiteSpace(t.FieldLayoutJson), TicketLayout.ParseOrDefault(t.FieldLayoutJson));

    public static TicketTemplateRenderModel? ToRenderModel(BusTicketTemplate? t) => t is null
        ? null
        : new TicketTemplateRenderModel(
            $"data:{t.ContentType};base64,{Convert.ToBase64String(t.ImageData)}",
            TicketLayout.ParseOrDefault(t.FieldLayoutJson));

    /// <summary>Verifies the bytes really are the image type declared by the client.</summary>
    public static bool MatchesDeclaredType(byte[] d, string contentType) => contentType.ToLowerInvariant() switch
    {
        "image/png" => d.Length > 8 && d[0] == 0x89 && d[1] == 0x50 && d[2] == 0x4E && d[3] == 0x47,
        "image/jpeg" => d.Length > 3 && d[0] == 0xFF && d[1] == 0xD8 && d[2] == 0xFF,
        "image/webp" => d.Length > 12 && d[0] == 'R' && d[1] == 'I' && d[2] == 'F' && d[3] == 'F' && d[8] == 'W' && d[9] == 'E' && d[10] == 'B' && d[11] == 'P',
        _ => false
    };
}

// ---- Set / replace -------------------------------------------------------------------------

public record SetBusTicketTemplateCommand(Guid BusId, string FileName, string ContentType, byte[] Data, string? FieldLayoutJson)
    : IRequest<Result<BusTicketTemplateDto>>;

public class SetBusTicketTemplateCommandValidator : AbstractValidator<SetBusTicketTemplateCommand>
{
    public SetBusTicketTemplateCommandValidator()
    {
        RuleFor(x => x.BusId).NotEmpty();
        RuleFor(x => x.FileName).NotEmpty().MaximumLength(200);
        RuleFor(x => x.ContentType).Must(c => BusTicketTemplate.AllowedContentTypes.Contains(c, StringComparer.OrdinalIgnoreCase))
            .WithMessage("Only PNG, JPEG or WebP images are supported. Convert PDFs to an image first.");
        RuleFor(x => x.Data).NotEmpty().WithMessage("The template image is empty.")
            .Must(d => d.Length <= BusTicketTemplate.MaxImageBytes).WithMessage("The template image must be 5 MB or smaller.");
        RuleFor(x => x).Must(x => TicketTemplateMapping.MatchesDeclaredType(x.Data, x.ContentType))
            .When(x => x.Data is { Length: > 0 })
            .WithName("Data").WithMessage("The file content does not match its image type.");
        RuleFor(x => x.FieldLayoutJson).Custom((json, ctx) =>
        {
            if (!TicketLayout.TryParse(json, out _, out var error)) ctx.AddFailure("FieldLayoutJson", error!);
        });
    }
}

public class SetBusTicketTemplateCommandHandler : IRequestHandler<SetBusTicketTemplateCommand, Result<BusTicketTemplateDto>>
{
    private readonly IApplicationDbContext _db;
    private readonly IAuditLogService _audit;
    private readonly ITicketRealtimeNotifier _notifier;

    public SetBusTicketTemplateCommandHandler(IApplicationDbContext db, IAuditLogService audit, ITicketRealtimeNotifier notifier)
        => (_db, _audit, _notifier) = (db, audit, notifier);

    public async Task<Result<BusTicketTemplateDto>> Handle(SetBusTicketTemplateCommand request, CancellationToken ct)
    {
        if (!await _db.Buses.AnyAsync(b => b.Id == request.BusId, ct))
            return Result.Failure<BusTicketTemplateDto>(Error.NotFound($"Bus {request.BusId} was not found."));

        // IgnoreQueryFilters: a previously removed (soft-deleted) template is revived rather than
        // duplicated, because BusId carries a unique index and the revision counter must keep climbing.
        var template = await _db.BusTicketTemplates.IgnoreQueryFilters().FirstOrDefaultAsync(t => t.BusId == request.BusId, ct);
        try
        {
            if (template is { IsDeleted: true })
            {
                template.IsDeleted = false;
                template.DeletedAtUtc = null;
                template.DeletedBy = null;
            }

            if (template is null)
            {
                template = BusTicketTemplate.Create(request.BusId, request.FileName, request.ContentType, request.Data, request.FieldLayoutJson);
                _db.BusTicketTemplates.Add(template);
            }
            else
            {
                template.Replace(request.FileName, request.ContentType, request.Data, request.FieldLayoutJson);
            }
            await _db.SaveChangesAsync(ct);
        }
        catch (DomainException ex)
        {
            return Result.Failure<BusTicketTemplateDto>(Error.Validation(new Dictionary<string, string[]> { ["file"] = new[] { ex.Message } }));
        }
        catch (DbUpdateConcurrencyException)
        {
            return Result.Failure<BusTicketTemplateDto>(Error.Conflict("The ticket template was changed by someone else. Reload and try again."));
        }

        await _audit.LogAsync("SetBusTicketTemplate", nameof(BusTicketTemplate), template.Id.ToString(), request.FileName, ct);
        await _notifier.TicketTemplateChangedAsync(request.BusId, template.Revision, true, ct);
        return Result.Success(TicketTemplateMapping.ToDto(request.BusId, template));
    }
}

// ---- Layout only ---------------------------------------------------------------------------

public record UpdateBusTicketLayoutCommand(Guid BusId, IReadOnlyList<TicketFieldPlacement> Fields) : IRequest<Result<BusTicketTemplateDto>>;

public class UpdateBusTicketLayoutCommandValidator : AbstractValidator<UpdateBusTicketLayoutCommand>
{
    public UpdateBusTicketLayoutCommandValidator()
    {
        RuleFor(x => x.BusId).NotEmpty();
        RuleFor(x => x.Fields).NotNull().NotEmpty().WithMessage("Provide at least one field placement.");
        RuleFor(x => x.Fields).Custom((fields, ctx) =>
        {
            if (fields is null) return;
            if (!TicketLayout.TryParse(TicketLayout.Serialize(fields), out _, out var error)) ctx.AddFailure("Fields", error!);
        });
    }
}

public class UpdateBusTicketLayoutCommandHandler : IRequestHandler<UpdateBusTicketLayoutCommand, Result<BusTicketTemplateDto>>
{
    private readonly IApplicationDbContext _db;
    private readonly IAuditLogService _audit;
    private readonly ITicketRealtimeNotifier _notifier;

    public UpdateBusTicketLayoutCommandHandler(IApplicationDbContext db, IAuditLogService audit, ITicketRealtimeNotifier notifier)
        => (_db, _audit, _notifier) = (db, audit, notifier);

    public async Task<Result<BusTicketTemplateDto>> Handle(UpdateBusTicketLayoutCommand request, CancellationToken ct)
    {
        var template = await _db.BusTicketTemplates.FirstOrDefaultAsync(t => t.BusId == request.BusId, ct);
        if (template is null)
            return Result.Failure<BusTicketTemplateDto>(Error.NotFound("This bus has no ticket template yet. Upload a design first."));

        template.UpdateLayout(TicketLayout.Serialize(request.Fields));
        try { await _db.SaveChangesAsync(ct); }
        catch (DbUpdateConcurrencyException)
        {
            return Result.Failure<BusTicketTemplateDto>(Error.Conflict("The ticket template was changed by someone else. Reload and try again."));
        }

        await _audit.LogAsync("UpdateBusTicketLayout", nameof(BusTicketTemplate), template.Id.ToString(), null, ct);
        await _notifier.TicketTemplateChangedAsync(request.BusId, template.Revision, true, ct);
        return Result.Success(TicketTemplateMapping.ToDto(request.BusId, template));
    }
}

// ---- Remove (revert to the system-generated design) ------------------------------------------

public record RemoveBusTicketTemplateCommand(Guid BusId) : IRequest<Result>;

public class RemoveBusTicketTemplateCommandHandler : IRequestHandler<RemoveBusTicketTemplateCommand, Result>
{
    private readonly IApplicationDbContext _db;
    private readonly IAuditLogService _audit;
    private readonly ITicketRealtimeNotifier _notifier;

    public RemoveBusTicketTemplateCommandHandler(IApplicationDbContext db, IAuditLogService audit, ITicketRealtimeNotifier notifier)
        => (_db, _audit, _notifier) = (db, audit, notifier);

    public async Task<Result> Handle(RemoveBusTicketTemplateCommand request, CancellationToken ct)
    {
        var template = await _db.BusTicketTemplates.FirstOrDefaultAsync(t => t.BusId == request.BusId, ct);
        if (template is null)
            return Result.Failure(Error.NotFound("This bus has no custom ticket template."));

        _db.BusTicketTemplates.Remove(template);
        await _db.SaveChangesAsync(ct);
        await _audit.LogAsync("RemoveBusTicketTemplate", nameof(BusTicketTemplate), template.Id.ToString(), null, ct);
        await _notifier.TicketTemplateChangedAsync(request.BusId, 0, false, ct);
        return Result.Success();
    }
}

// ---- Reads ---------------------------------------------------------------------------------

public record GetBusTicketTemplateQuery(Guid BusId) : IRequest<Result<BusTicketTemplateDto>>;

public class GetBusTicketTemplateQueryHandler : IRequestHandler<GetBusTicketTemplateQuery, Result<BusTicketTemplateDto>>
{
    private readonly IApplicationDbContext _db;
    public GetBusTicketTemplateQueryHandler(IApplicationDbContext db) => _db = db;

    public async Task<Result<BusTicketTemplateDto>> Handle(GetBusTicketTemplateQuery request, CancellationToken ct)
    {
        if (!await _db.Buses.AnyAsync(b => b.Id == request.BusId, ct))
            return Result.Failure<BusTicketTemplateDto>(Error.NotFound($"Bus {request.BusId} was not found."));

        var template = await _db.BusTicketTemplates.AsNoTracking().FirstOrDefaultAsync(t => t.BusId == request.BusId, ct);
        return Result.Success(TicketTemplateMapping.ToDto(request.BusId, template));
    }
}

public record GetBusTicketTemplateImageQuery(Guid BusId) : IRequest<Result<TicketTemplateImage>>;

public class GetBusTicketTemplateImageQueryHandler : IRequestHandler<GetBusTicketTemplateImageQuery, Result<TicketTemplateImage>>
{
    private readonly IApplicationDbContext _db;
    public GetBusTicketTemplateImageQueryHandler(IApplicationDbContext db) => _db = db;

    public async Task<Result<TicketTemplateImage>> Handle(GetBusTicketTemplateImageQuery request, CancellationToken ct)
    {
        var t = await _db.BusTicketTemplates.AsNoTracking().FirstOrDefaultAsync(x => x.BusId == request.BusId, ct);
        return t is null
            ? Result.Failure<TicketTemplateImage>(Error.NotFound("This bus has no custom ticket template."))
            : Result.Success(new TicketTemplateImage(t.ImageData, t.ContentType, t.Revision));
    }
}

/// <summary>Renders a sample ticket on the bus's design so admins can check field placement before selling.</summary>
public record PreviewBusTicketQuery(Guid BusId) : IRequest<Result<string>>;

public class PreviewBusTicketQueryHandler : IRequestHandler<PreviewBusTicketQuery, Result<string>>
{
    private readonly IApplicationDbContext _db;
    private readonly IPrintTicketService _printer;
    private readonly IDateTimeProvider _clock;

    public PreviewBusTicketQueryHandler(IApplicationDbContext db, IPrintTicketService printer, IDateTimeProvider clock)
        => (_db, _printer, _clock) = (db, printer, clock);

    public async Task<Result<string>> Handle(PreviewBusTicketQuery request, CancellationToken ct)
    {
        var bus = await _db.Buses.AsNoTracking().FirstOrDefaultAsync(b => b.Id == request.BusId, ct);
        if (bus is null)
            return Result.Failure<string>(Error.NotFound($"Bus {request.BusId} was not found."));

        var template = await _db.BusTicketTemplates.AsNoTracking().FirstOrDefaultAsync(t => t.BusId == request.BusId, ct);
        var now = _clock.UtcNow;
        var sample = new PrintTicketDto(
            Guid.Empty, "TKT-SAMPLE-0001", bus.Number, "Dhaka - Chattogram", "A1",
            DateOnly.FromDateTime(now.UtcDateTime.AddDays(1)), new TimeOnly(21, 30),
            "Sample Passenger", "01700000000", null, "Male", 30, 1200m,
            TicketStatus.Sold, "preview", now, null, null, string.Empty);

        return Result.Success(await _printer.GenerateHtmlAsync(sample, TicketTemplateMapping.ToRenderModel(template), autoPrint: false, cancellationToken: ct));
    }
}
