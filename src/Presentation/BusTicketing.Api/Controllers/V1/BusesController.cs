using Asp.Versioning;
using BusTicketing.Api.Middleware;
using BusTicketing.Application.Common.Models;
using BusTicketing.Application.Features.Buses;
using BusTicketing.Domain.Enums;
using MediatR;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace BusTicketing.Api.Controllers.V1;

[ApiController]
[ApiVersion("1.0")]
[Route("api/v{version:apiVersion}/buses")]
[Authorize]
[Produces("application/json")]
public class BusesController : ControllerBase
{
    private readonly ISender _sender;
    public BusesController(ISender sender) => _sender = sender;

    /// <summary>Lists buses with optional search and active-status filters, paginated.</summary>
    [HttpGet]
    [ProducesResponseType(typeof(PaginatedList<BusDto>), StatusCodes.Status200OK)]
    public async Task<ActionResult<PaginatedList<BusDto>>> GetAll(
        [FromQuery] string? search, [FromQuery] bool? isActive,
        [FromQuery] int pageNumber = 1, [FromQuery] int pageSize = 20, CancellationToken cancellationToken = default)
        => Ok(await _sender.Send(new GetBusesQuery(search, isActive, pageNumber, pageSize), cancellationToken));

    /// <summary>Gets a single bus by id.</summary>
    [HttpGet("{id:guid}")]
    [ProducesResponseType(typeof(BusDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IResult> GetById(Guid id, CancellationToken cancellationToken)
        => (await _sender.Send(new GetBusByIdQuery(id), cancellationToken)).ToApiResult();

    /// <summary>Creates a new bus and auto-generates its seat layout (Rows x Columns). Admin only.</summary>
    [HttpPost]
    [Authorize(Roles = SystemRoles.Admin)]
    [ProducesResponseType(typeof(BusDto), StatusCodes.Status201Created)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IResult> Create([FromBody] CreateBusCommand command, CancellationToken cancellationToken)
    {
        var result = await _sender.Send(command, cancellationToken);
        return result.ToApiResult(b => Microsoft.AspNetCore.Http.Results.Created($"/api/v1/buses/{b.Id}", b));
    }

    /// <summary>Updates a bus's number and operator name. Admin only.</summary>
    [HttpPut("{id:guid}")]
    [Authorize(Roles = SystemRoles.Admin)]
    [ProducesResponseType(typeof(BusDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    [ProducesResponseType(StatusCodes.Status409Conflict)]
    public async Task<IResult> Update(Guid id, [FromBody] UpdateBusRequest request, CancellationToken cancellationToken)
        => (await _sender.Send(new UpdateBusCommand(id, request.Number, request.OperatorName, request.LayoutConfigJson), cancellationToken)).ToApiResult();

    /// <summary>Activates or deactivates a bus (deactivated buses cannot be scheduled). Admin only.</summary>
    [HttpPatch("{id:guid}/status")]
    [Authorize(Roles = SystemRoles.Admin)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IResult> SetActiveStatus(Guid id, [FromBody] SetActiveStatusRequest request, CancellationToken cancellationToken)
        => (await _sender.Send(new SetBusActiveCommand(id, request.IsActive), cancellationToken)).ToApiResult();

    /// <summary>Gets the bus's ticket design settings and field layout (defaults when none uploaded).</summary>
    [HttpGet("{id:guid}/ticket-template")]
    [ProducesResponseType(typeof(BusTicketTemplateDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IResult> GetTicketTemplate(Guid id, CancellationToken cancellationToken)
        => (await _sender.Send(new GetBusTicketTemplateQuery(id), cancellationToken)).ToApiResult();

    /// <summary>Streams the uploaded design image. The revision is returned as an ETag so clients can cache safely.</summary>
    [HttpGet("{id:guid}/ticket-template/image")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IResult> GetTicketTemplateImage(Guid id, CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new GetBusTicketTemplateImageQuery(id), cancellationToken);
        if (result.IsFailure) return result.ToApiResult();
        return Microsoft.AspNetCore.Http.Results.File(result.Value.Data, result.Value.ContentType,
            entityTag: new Microsoft.Net.Http.Headers.EntityTagHeaderValue($"\"{result.Value.Revision}\""));
    }

    /// <summary>Renders a sample ticket on the bus's design (or the system design) for checking field placement.</summary>
    [HttpGet("{id:guid}/ticket-template/preview")]
    [Produces("text/html")]
    [ProducesResponseType(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IResult> PreviewTicket(Guid id, CancellationToken cancellationToken)
    {
        var result = await _sender.Send(new PreviewBusTicketQuery(id), cancellationToken);
        return result.IsFailure ? result.ToApiResult() : Microsoft.AspNetCore.Http.Results.Content(result.Value, "text/html");
    }

    /// <summary>
    /// Sets or replaces the bus's ticket design from a demo ticket photo or scanned copy (PNG, JPEG or
    /// WebP, max 5 MB). Optional <c>layout</c> is a JSON array of field placements. Admin only.
    /// </summary>
    [HttpPut("{id:guid}/ticket-template")]
    [Authorize(Roles = SystemRoles.Admin)]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(6 * 1024 * 1024)]
    [ProducesResponseType(typeof(BusTicketTemplateDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status400BadRequest)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IResult> SetTicketTemplate(Guid id, IFormFile file, [FromForm] string? layout, CancellationToken cancellationToken)
    {
        using var buffer = new MemoryStream();
        await file.CopyToAsync(buffer, cancellationToken);
        var result = await _sender.Send(
            new SetBusTicketTemplateCommand(id, file.FileName, file.ContentType, buffer.ToArray(), layout), cancellationToken);
        return result.ToApiResult();
    }

    /// <summary>Repositions the fields on the existing design without re-uploading the image. Admin only.</summary>
    [HttpPut("{id:guid}/ticket-template/layout")]
    [Authorize(Roles = SystemRoles.Admin)]
    [ProducesResponseType(typeof(BusTicketTemplateDto), StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IResult> UpdateTicketLayout(Guid id, [FromBody] UpdateTicketLayoutRequest request, CancellationToken cancellationToken)
        => (await _sender.Send(new UpdateBusTicketLayoutCommand(id, request.Fields ?? new()), cancellationToken)).ToApiResult();

    /// <summary>Removes the custom design; new tickets revert to the system-generated design. Admin only.</summary>
    [HttpDelete("{id:guid}/ticket-template")]
    [Authorize(Roles = SystemRoles.Admin)]
    [ProducesResponseType(StatusCodes.Status204NoContent)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<IResult> RemoveTicketTemplate(Guid id, CancellationToken cancellationToken)
        => (await _sender.Send(new RemoveBusTicketTemplateCommand(id), cancellationToken)).ToApiResult();
}

public record UpdateBusRequest(string Number, string OperatorName, string? LayoutConfigJson = null);

public record UpdateTicketLayoutRequest(List<TicketFieldPlacement>? Fields);
