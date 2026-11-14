using BusTicketing.Domain.Common;
using BusTicketing.Domain.Exceptions;

namespace BusTicketing.Domain.Entities;

/// <summary>
/// The ticket design an operator uploads for one bus: a demo ticket photo or scanned copy plus
/// the positions of the booking fields on it. Every ticket sold for the bus is rendered onto this
/// image. A bus without a template falls back to the system-generated design.
/// </summary>
public class BusTicketTemplate : BaseEntity
{
    public const int MaxImageBytes = 5 * 1024 * 1024;
    public static readonly string[] AllowedContentTypes = { "image/png", "image/jpeg", "image/webp" };

    public Guid BusId { get; private set; }
    public string FileName { get; private set; } = default!;
    public string ContentType { get; private set; } = default!;
    public byte[] ImageData { get; private set; } = default!;

    /// <summary>JSON array of field placements (percent coordinates); null means "use the default layout".</summary>
    public string? FieldLayoutJson { get; private set; }

    /// <summary>Increments on every change so clients can cache-bust the image and re-render live.</summary>
    public int Revision { get; private set; } = 1;

    private BusTicketTemplate() { } // EF Core

    public static BusTicketTemplate Create(Guid busId, string fileName, string contentType, byte[] imageData, string? fieldLayoutJson)
    {
        var template = new BusTicketTemplate { BusId = busId };
        template.Replace(fileName, contentType, imageData, fieldLayoutJson);
        template.Revision = 1;
        return template;
    }

    public void Replace(string fileName, string contentType, byte[] imageData, string? fieldLayoutJson)
    {
        if (string.IsNullOrWhiteSpace(fileName))
            throw new DomainException("Template file name is required.");
        if (!AllowedContentTypes.Contains(contentType, StringComparer.OrdinalIgnoreCase))
            throw new DomainException($"Template content type \"{contentType}\" is not supported.");
        if (imageData is null || imageData.Length == 0)
            throw new DomainException("Template image is empty.");
        if (imageData.Length > MaxImageBytes)
            throw new DomainException("Template image exceeds the 5 MB limit.");

        FileName = Path.GetFileName(fileName.Trim());
        ContentType = contentType.ToLowerInvariant();
        ImageData = imageData;
        FieldLayoutJson = string.IsNullOrWhiteSpace(fieldLayoutJson) ? null : fieldLayoutJson;
        Revision++;
    }

    public void UpdateLayout(string? fieldLayoutJson)
    {
        FieldLayoutJson = string.IsNullOrWhiteSpace(fieldLayoutJson) ? null : fieldLayoutJson;
        Revision++;
    }
}
