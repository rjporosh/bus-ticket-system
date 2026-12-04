using System.Globalization;
using System.Net;
using System.Text;
using BusTicketing.Application.Common.Interfaces;
using BusTicketing.Application.Features.Booking;
using BusTicketing.Application.Features.Buses;
using BusTicketing.Domain.Enums;

namespace BusTicketing.Infrastructure.Services;

/// <summary>
/// Renders printable tickets. Every dynamic value is HTML-encoded: passenger names and remarks are
/// user input and must never reach the print page as markup.
/// </summary>
public class PrintTicketService : IPrintTicketService
{
    private readonly IQrCodeService _qrCodeService;

    public PrintTicketService(IQrCodeService qrCodeService) => _qrCodeService = qrCodeService;

    public async Task<string> GenerateHtmlAsync(
        PrintTicketDto ticket,
        TicketTemplateRenderModel? template = null,
        bool autoPrint = true,
        CancellationToken cancellationToken = default)
    {
        var qrPng = await _qrCodeService.GeneratePngAsync(ticket.TicketNumber, cancellationToken);
        var qrUri = "data:image/png;base64," + Convert.ToBase64String(qrPng);

        var body = template is null ? RenderDefaultDesign(ticket, qrUri) : RenderOnTemplate(ticket, template, qrUri);
        return WrapDocument(ticket.TicketNumber, body, autoPrint);
    }

    private static string RenderDefaultDesign(PrintTicketDto t, string qrUri)
    {
        var sold = t.Status == TicketStatus.Sold;
        var sb = new StringBuilder();
        sb.Append("<div class=\"ticket\">");
        sb.Append("<div class=\"ticket-header\"><h1>Bus Ticketing System</h1><p>Official Travel Ticket</p></div>");
        sb.Append("<div class=\"ticket-body\">");
        sb.Append("<div class=\"ticket-number\">").Append(E(t.TicketNumber)).Append("</div>");
        sb.Append("<div class=\"center\"><span class=\"status ").Append(sold ? "ok" : "bad").Append("\">")
          .Append(sold ? "Sold" : "Cancelled").Append("</span></div>");
        sb.Append("<div class=\"grid\">");
        Cell(sb, "Passenger", t.PassengerName);
        Cell(sb, "Mobile", t.MobileNumber);
        Cell(sb, "Route", t.RouteName);
        Cell(sb, "Bus", t.BusNumber);
        Cell(sb, "Seat", t.SeatNumber);
        Cell(sb, "Travel Date", Date(t));
        Cell(sb, "Departure", Time(t));
        Cell(sb, "Age / Gender", $"{(t.Age.HasValue ? t.Age + " years" : "—")} {t.Gender}".Trim());
        Cell(sb, "NID / Passport", string.IsNullOrWhiteSpace(t.NidOrPassport) ? "—" : t.NidOrPassport, full: true);
        sb.Append("</div>");
        sb.Append("<div class=\"fare\"><div class=\"fare-label\">Total Fare Paid</div><div class=\"fare-amount\">")
          .Append(E(Fare(t))).Append("</div></div>");
        sb.Append("<div class=\"grid\">");
        Cell(sb, "Sold By", t.SoldByUsername);
        Cell(sb, "Sold At", t.SoldAtUtc.ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture));
        sb.Append("</div>");
        sb.Append("<div class=\"center\"><img class=\"qr\" alt=\"Ticket QR code\" src=\"").Append(qrUri).Append("\"></div>");
        if (!sold)
        {
            sb.Append("<div class=\"cancellation-box\"><div class=\"label\">Cancellation Reason</div><div class=\"value\">")
              .Append(E(string.IsNullOrWhiteSpace(t.CancellationReason) ? "—" : t.CancellationReason))
              .Append("</div><div class=\"label\" style=\"margin-top:4px\">Cancelled At</div><div class=\"value\">")
              .Append(E(t.CancelledAtUtc?.ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture) ?? "—"))
              .Append("</div></div>");
        }
        sb.Append("</div>");
        sb.Append("<div class=\"footer\">Generated on ")
          .Append(DateTime.UtcNow.ToString("yyyy-MM-dd HH:mm", CultureInfo.InvariantCulture))
          .Append(" UTC | Bus Ticketing System</div></div>");
        return sb.ToString();
    }

    private static string RenderOnTemplate(PrintTicketDto t, TicketTemplateRenderModel template, string qrUri)
    {
        var sb = new StringBuilder();
        var visibleFields = template.Fields.Where(f => f.Visible).ToList();
        var textFields = visibleFields.Where(f => f.Key != TicketLayout.Qr).ToList();
        sb.Append("<div class=\"sheet\"><img class=\"bg\" alt=\"Ticket design\" src=\"").Append(E(template.ImageDataUri)).Append("\">");

        foreach (var field in visibleFields)
        {
            var pos = string.Create(CultureInfo.InvariantCulture, $"left:{field.X}%;top:{field.Y}%;");
            if (field.Key == TicketLayout.Qr)
            {
                sb.Append("<img class=\"qr-abs\" alt=\"Ticket QR code\" style=\"").Append(pos)
                  .Append(string.Create(CultureInfo.InvariantCulture, $"width:{field.FontSize}%;"))
                  .Append("\" src=\"").Append(qrUri).Append("\">");
                continue;
            }

            var value = FieldValue(t, field.Key);
            if (value is null) continue;

            // Placements store origins rather than text-box dimensions. Bound text by
            // the next field on the same line, then reduce its font size when wrapping
            // would otherwise run into the next row of fields.
            var maxWidth = GetFieldMaxWidth(field, visibleFields);
            var fontSize = FitFieldFontSize(value, field.FontSize, maxWidth, field, textFields);
            sb.Append("<span class=\"f\" style=\"").Append(pos)
              .Append(string.Create(CultureInfo.InvariantCulture, $"max-width:{maxWidth}%;font-size:{fontSize}cqw;"))
              .Append("color:").Append(E(field.Color)).Append(';')
              .Append(field.Bold ? "font-weight:700;" : "")
              .Append("\">").Append(E(value)).Append("</span>");
        }

        if (t.Status != TicketStatus.Sold)
            sb.Append("<div class=\"stamp\">CANCELLED</div>");

        return sb.Append("</div>").ToString();
    }

    private static double GetFieldMaxWidth(TicketFieldPlacement field, IReadOnlyCollection<TicketFieldPlacement> fields)
    {
        var nextField = fields
            .Where(candidate => candidate.Key != field.Key && candidate.X > field.X
                && Math.Abs(candidate.Y - field.Y) <= Math.Max(field.FontSize, candidate.FontSize) * 1.5)
            .Select(candidate => candidate.X)
            .DefaultIfEmpty(100)
            .Min();

        return Math.Max(0, Math.Min(100 - field.X, nextField - field.X - 1));
    }

    private static double FitFieldFontSize(
        string value,
        double requestedFontSize,
        double maxWidth,
        TicketFieldPlacement field,
        IReadOnlyCollection<TicketFieldPlacement> fields)
    {
        var nextRow = fields
            .Where(candidate => candidate.Key != field.Key && candidate.Y > field.Y
                && candidate.X < field.X + maxWidth)
            .Select(candidate => candidate.Y)
            .DefaultIfEmpty(100)
            .Min();
        var availableHeight = Math.Max(1, nextRow - field.Y - 1);
        var fontSize = requestedFontSize;

        for (var attempt = 0; attempt < 8; attempt++)
        {
            var charactersPerLine = Math.Max(1, maxWidth / (fontSize * 0.55));
            var lines = Math.Max(1, Math.Ceiling(value.Length / charactersPerLine));
            var estimatedHeight = lines * fontSize * 1.2;
            if (estimatedHeight <= availableHeight) break;
            fontSize = Math.Max(0.5, fontSize * availableHeight / estimatedHeight * 0.95);
        }

        return fontSize;
    }

    private static string? FieldValue(PrintTicketDto t, string key) => key switch
    {
        TicketLayout.TicketNumber => t.TicketNumber,
        TicketLayout.Passenger => t.PassengerName,
        TicketLayout.Mobile => t.MobileNumber,
        TicketLayout.Route => t.RouteName,
        TicketLayout.Bus => t.BusNumber,
        TicketLayout.Seat => t.SeatNumber,
        TicketLayout.TravelDate => Date(t),
        TicketLayout.Departure => Time(t),
        TicketLayout.Fare => Fare(t),
        TicketLayout.Status => t.Status == TicketStatus.Sold ? "Sold" : "Cancelled",
        _ => null
    };

    private static string Date(PrintTicketDto t) => t.TravelDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);
    private static string Time(PrintTicketDto t) => t.DepartureTime.ToString("hh\\:mm", CultureInfo.InvariantCulture);
    private static string Fare(PrintTicketDto t) => "৳" + t.FareAmount.ToString("N2", CultureInfo.InvariantCulture);
    private static string E(string? value) => WebUtility.HtmlEncode(value ?? string.Empty);

    private static void Cell(StringBuilder sb, string label, string value, bool full = false)
        => sb.Append("<div class=\"cell").Append(full ? " full" : "").Append("\"><div class=\"label\">")
             .Append(E(label)).Append("</div><div class=\"value\">").Append(E(value)).Append("</div></div>");

    private static string WrapDocument(string ticketNumber, string body, bool autoPrint) =>
        "<!DOCTYPE html><html lang=\"en\"><head><meta charset=\"UTF-8\">" +
        "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\">" +
        "<title>Ticket " + E(ticketNumber) + "</title><style>" + Css + "</style></head><body>" +
        body + (autoPrint ? "<script>window.onload=function(){window.print();}</script>" : "") +
        "</body></html>";

    private const string Css =
        "*{box-sizing:border-box;margin:0;padding:0}" +
        "body{font-family:'Segoe UI',Tahoma,Geneva,Verdana,sans-serif;background:#f3f4f6;padding:20px}" +
        ".ticket{max-width:700px;margin:0 auto;background:#fff;border-radius:12px;box-shadow:0 4px 24px rgba(0,0,0,.12);overflow:hidden}" +
        ".ticket-header{background:linear-gradient(135deg,#0f766e,#134e4a);color:#fff;padding:24px;text-align:center}" +
        ".ticket-header h1{font-size:1.5rem;margin-bottom:4px}.ticket-header p{font-size:.9rem;opacity:.9}" +
        ".ticket-body{padding:24px}.center{text-align:center;margin-bottom:16px}" +
        ".ticket-number{font-size:1.25rem;font-weight:700;color:#0f766e;text-align:center;margin-bottom:12px;font-family:'Courier New',monospace}" +
        ".grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:12px;margin-bottom:16px}" +
        ".cell{min-width:0;background:#f8fafc;padding:10px 12px;border-radius:6px;border-left:3px solid #0f766e}.cell.full{grid-column:span 2}" +
        ".label{font-size:.75rem;text-transform:uppercase;color:#64748b;letter-spacing:.5px;margin-bottom:2px}" +
        ".value{font-size:.95rem;font-weight:600;color:#0f172a;min-width:0;overflow-wrap:anywhere;word-break:normal}" +
        ".fare{text-align:center;padding:16px;background:#ecfdf5;border-radius:6px;margin:16px 0}" +
        ".fare-label{font-size:.85rem;color:#047857}.fare-amount{font-size:1.75rem;font-weight:700;color:#065f46}" +
        ".status{display:inline-block;padding:4px 12px;border-radius:4px;font-size:.85rem;font-weight:600}" +
        ".status.ok{color:#2e7d32;background:#e8f5e9}.status.bad{color:#c62828;background:#ffebee}" +
        ".qr{width:120px;height:120px}.cancellation-box{background:#ffebee;border-left:3px solid #c62828;padding:12px;border-radius:6px}" +
        ".cancellation-box .label{color:#c62828}.footer{text-align:center;padding:16px;color:#888;font-size:.8rem;border-top:1px solid #eee}" +
        ".sheet{position:relative;width:100%;max-width:900px;margin:0 auto;container-type:inline-size;background:#fff;box-shadow:0 4px 24px rgba(0,0,0,.12);break-inside:avoid}" +
        ".sheet .bg{display:block;width:100%;height:auto}.f{position:absolute;display:block;white-space:normal;overflow-wrap:anywhere;word-break:normal;line-height:1.2;font-family:'Segoe UI',Arial,sans-serif}" +
        ".qr-abs{position:absolute;height:auto;aspect-ratio:1/1}" +
        ".stamp{position:absolute;inset:0;display:grid;place-items:center;font-size:14cqw;font-weight:800;color:rgba(198,40,40,.35);transform:rotate(-18deg);pointer-events:none}" +
        "@media print{html,body{background:#fff!important;margin:0;padding:0;-webkit-print-color-adjust:exact;print-color-adjust:exact}.ticket,.sheet{box-shadow:none;max-width:100%;margin:0 auto;break-inside:avoid}.ticket{width:100%;border-radius:0}.ticket-header,.fare,.cell,.status{print-color-adjust:exact;-webkit-print-color-adjust:exact}}" +
        "@page{size:auto;margin:8mm}";
}
