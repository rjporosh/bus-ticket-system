using BusTicketing.Application.Features.Booking;
using BusTicketing.Application.Features.Buses;
using BusTicketing.Domain.Entities;
using BusTicketing.Domain.Enums;
using BusTicketing.Domain.Exceptions;
using BusTicketing.Infrastructure.Services;
using FluentAssertions;
using Xunit;

namespace BusTicketing.UnitTests.Application;

public class TicketTemplateTests
{
    private static readonly byte[] Png = { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0 };

    private static PrintTicketDto Ticket(string passenger = "Rahim", TicketStatus status = TicketStatus.Sold) => new(
        Guid.NewGuid(), "TKT-1", "Bus-1", "Dhaka - Sylhet", "B4", new DateOnly(2026, 12, 1), new TimeOnly(9, 15),
        passenger, "01700000000", null, "Male", 30, 750m, status, "booth", DateTimeOffset.UtcNow, "Changed plan", DateTimeOffset.UtcNow, "");

    private readonly PrintTicketService _printer = new(new QrCodeService());

    [Fact]
    public async Task Template_DrawsBookingDataOnTheUploadedImage_AtTheConfiguredPosition()
    {
        var model = new TicketTemplateRenderModel("data:image/png;base64,AAAA",
            new[] { new TicketFieldPlacement(TicketLayout.Passenger, 12.5, 40, 3, "#ff0000", true) });

        var html = await _printer.GenerateHtmlAsync(Ticket(), model, autoPrint: false);

        html.Should().Contain("class=\"bg\"").And.Contain("data:image/png;base64,AAAA");
        html.Should().Contain("left:12.5%;top:40%;").And.Contain("font-size:3cqw;").And.Contain("color:#ff0000;");
        html.Should().Contain(">Rahim<");
        html.Should().NotContain("01700000000", "fields the admin did not place must not be printed");
    }

    [Fact]
    public async Task Template_LongFields_WrapWithinTheRemainingTicketCanvas()
    {
        var longPassenger = new string('R', 180);
        var model = new TicketTemplateRenderModel("data:image/png;base64,AAAA",
            new[] { new TicketFieldPlacement(TicketLayout.Passenger, 88, 40, 2.4) });

        var html = await _printer.GenerateHtmlAsync(Ticket(passenger: longPassenger), model, autoPrint: false);

        html.Should().Contain("max-width:12%;font-size:2.4cqw;");
        html.Should().Contain("white-space:normal");
        html.Should().Contain("overflow-wrap:anywhere");
        html.Should().Contain(longPassenger);
    }

    [Fact]
    public async Task DefaultTicket_LongPassengerAndRouteValues_AreAllowedToWrap()
    {
        var longPassenger = new string('P', 180);
        var html = await _printer.GenerateHtmlAsync(Ticket(passenger: longPassenger) with { RouteName = new string('D', 220) }, autoPrint: false);

        html.Should().Contain(longPassenger);
        html.Should().Contain(new string('D', 220));
        html.Should().Contain("max-width:69%;font-size:");
        html.Should().NotContain("left:6%;top:26%;max-width:69%;font-size:2.4cqw;");
        html.Should().Contain("overflow-wrap:anywhere");
        html.Should().Contain("@page{size:auto;margin:8mm}");
    }

    [Fact]
    public async Task HiddenFields_AreNotRendered()
    {
        var model = new TicketTemplateRenderModel("data:image/png;base64,AAAA",
            new[] { new TicketFieldPlacement(TicketLayout.Passenger, 1, 1, Visible: false) });

        (await _printer.GenerateHtmlAsync(Ticket(), model, false)).Should().NotContain("Rahim");
    }

    [Fact]
    public async Task CancelledTicket_GetsAStampOnCustomDesigns()
    {
        var model = new TicketTemplateRenderModel("data:image/png;base64,AAAA", TicketLayout.Default);
        (await _printer.GenerateHtmlAsync(Ticket(status: TicketStatus.Cancelled), model, false)).Should().Contain("CANCELLED");
    }

    [Theory]
    [InlineData("<script>alert(1)</script>")]
    [InlineData("\"><img src=x onerror=alert(1)>")]
    public async Task UserSuppliedValues_AreEncoded_InBothDesigns(string hostile)
    {
        var model = new TicketTemplateRenderModel("data:image/png;base64,AAAA", TicketLayout.Default);

        foreach (var html in new[]
        {
            await _printer.GenerateHtmlAsync(Ticket(hostile), null, false),
            await _printer.GenerateHtmlAsync(Ticket(hostile), model, false)
        })
        {
            html.Should().NotContain(hostile);
            html.Should().NotContain("<script>alert");
            html.Should().NotContain("<img src=x");
        }
    }

    [Fact]
    public async Task AutoPrint_CanBeSwitchedOff_ForEmbeddedPreviews()
    {
        (await _printer.GenerateHtmlAsync(Ticket(), null, true)).Should().Contain("window.print()");
        (await _printer.GenerateHtmlAsync(Ticket(), null, false)).Should().NotContain("window.print()");
    }

    [Theory]
    [InlineData("[{\"key\":\"seat\",\"x\":10,\"y\":20}]", true)]
    [InlineData("[{\"key\":\"nope\",\"x\":10,\"y\":20}]", false)]
    [InlineData("[{\"key\":\"seat\",\"x\":101,\"y\":20}]", false)]
    [InlineData("[{\"key\":\"seat\",\"x\":1,\"y\":2,\"color\":\"red;background:url(x)\"}]", false)]
    [InlineData("[{\"key\":\"seat\",\"x\":1,\"y\":2},{\"key\":\"seat\",\"x\":3,\"y\":4}]", false)]
    [InlineData("not json", false)]
    [InlineData(null, true)]
    public void Layout_Validation(string? json, bool valid)
        => TicketLayout.TryParse(json, out _, out _).Should().Be(valid);

    [Fact]
    public void Layout_FallsBackToDefault_WhenMissing() => TicketLayout.ParseOrDefault(null).Should().BeEquivalentTo(TicketLayout.Default);

    [Fact]
    public void Template_RevisionIncreasesOnEveryChange()
    {
        var t = BusTicketTemplate.Create(Guid.NewGuid(), "a.png", "image/png", Png, null);
        var first = t.Revision;
        t.UpdateLayout("[]");
        t.Replace("b.png", "image/png", Png, null);
        t.Revision.Should().BeGreaterThan(first + 1);
    }

    [Theory]
    [InlineData("application/pdf")]
    [InlineData("image/svg+xml")]
    [InlineData("text/html")]
    public void Template_RejectsUnsupportedTypes(string type)
        => FluentActions.Invoking(() => BusTicketTemplate.Create(Guid.NewGuid(), "x", type, Png, null)).Should().Throw<DomainException>();

    [Fact]
    public void Template_RejectsOversizedImages()
        => FluentActions.Invoking(() => BusTicketTemplate.Create(Guid.NewGuid(), "x.png", "image/png", new byte[BusTicketTemplate.MaxImageBytes + 1], null))
            .Should().Throw<DomainException>();

    [Fact]
    public void MagicBytes_MustMatchDeclaredType()
    {
        TicketTemplateMapping.MatchesDeclaredType(Png, "image/png").Should().BeTrue();
        TicketTemplateMapping.MatchesDeclaredType(Png, "image/jpeg").Should().BeFalse();
        TicketTemplateMapping.MatchesDeclaredType(System.Text.Encoding.UTF8.GetBytes("<html><script>"), "image/png").Should().BeFalse();
    }
}
