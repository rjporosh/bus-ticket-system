using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Threading.Channels;
using BusTicketing.Application.Common.Interfaces;
using BusTicketing.Domain.Entities;
using BusTicketing.Domain.Enums;
using BusTicketing.Infrastructure.Persistence;
using FluentAssertions;
using Microsoft.AspNetCore.SignalR.Client;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Xunit;

namespace BusTicketing.IntegrationTests;

/// <summary>
/// End-to-end tests over the real HTTP pipeline and a real SignalR hub (in-memory test server):
/// a sale made by one user must reach every other connected user, ticket designs must render the
/// booking data, and unsafe uploads must be rejected.
/// </summary>
public class RealtimeTicketTests : IClassFixture<ApiWebApplicationFactory>, IAsyncLifetime
{
    private const string Password = "TestPass@123";
    private static readonly byte[] TinyPng = Convert.FromBase64String(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==");

    private readonly ApiWebApplicationFactory _factory;
    private Guid _busId, _scheduleId;
    private List<Guid> _seatIds = new();
    private readonly DateOnly _travelDate = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(3));
    private readonly List<HubConnection> _connections = new();

    public RealtimeTicketTests(ApiWebApplicationFactory factory) => _factory = factory;

    public async Task InitializeAsync()
    {
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var hasher = scope.ServiceProvider.GetRequiredService<IPasswordHasher>();

        var suffix = Guid.NewGuid().ToString("N")[..6];
        var admin = Role.Create("Admin", isSystemRole: true);
        var booth = Role.Create("BoothStaff", isSystemRole: true);
        var customer = Role.Create("Customer", isSystemRole: true);
        db.Roles.AddRange(admin, booth, customer);
        await db.SaveChangesAsync();

        foreach (var role in new[] { admin, booth })
            foreach (var p in new[] { Permission.BookingSell, Permission.BookingCancel, Permission.BookingViewOwn })
                db.RolePermissions.Add(RolePermission.Create(role.Id, p));

        db.Users.AddRange(
            User.Create("it_admin", "admin@it.test", hasher.Hash(Password), "Admin", admin.Id),
            User.Create("it_staff_a", "a@it.test", hasher.Hash(Password), "Staff A", booth.Id),
            User.Create("it_staff_b", "b@it.test", hasher.Hash(Password), "Staff B", booth.Id),
            User.Create("it_customer", "c@it.test", hasher.Hash(Password), "Customer", customer.Id));

        var from = Station.Create($"From-{suffix}", "Dhaka");
        var to = Station.Create($"To-{suffix}", "Chattogram");
        db.Stations.AddRange(from, to);
        await db.SaveChangesAsync();

        var route = Route.Create($"Dhaka-Ctg-{suffix}", from.Id, to.Id, 250, 360);
        db.Routes.Add(route);

        var bus = Bus.Create($"IT-{suffix}", $"DHAKA-{suffix}", "IT Operator", 8);
        var layout = SeatLayout.Generate(bus.Id, 2, 4, SeatClass.Economy);
        bus.AssignSeatLayout(layout);
        db.Buses.Add(bus);
        db.SeatLayouts.Add(layout);
        foreach (var seat in layout.Seats) db.Seats.Add(seat);
        await db.SaveChangesAsync();

        var all = DayOfWeekFlag.Monday | DayOfWeekFlag.Tuesday | DayOfWeekFlag.Wednesday | DayOfWeekFlag.Thursday
                  | DayOfWeekFlag.Friday | DayOfWeekFlag.Saturday | DayOfWeekFlag.Sunday;
        var schedule = Schedule.Create(bus.Id, route.Id, new TimeOnly(22, 0), new TimeOnly(4, 0), all,
            DateOnly.FromDateTime(DateTime.UtcNow.AddDays(-1)), null, 1200m);
        db.Schedules.Add(schedule);
        await db.SaveChangesAsync();

        _busId = bus.Id;
        _scheduleId = schedule.Id;
        _seatIds = layout.Seats.Where(s => !s.IsDriver).Select(s => s.Id).ToList();
    }

    public async Task DisposeAsync()
    {
        foreach (var c in _connections) await c.DisposeAsync();
    }

    private async Task<string> LoginAsync(string username)
    {
        var response = await _factory.CreateClient().PostAsJsonAsync("/api/v1/auth/login", new { Username = username, Password });
        response.StatusCode.Should().Be(HttpStatusCode.OK, "login for {0} must succeed", username);
        return (await response.Content.ReadFromJsonAsync<Tokens>())!.AccessToken;
    }

    private async Task<HttpClient> ClientAsync(string username)
    {
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", await LoginAsync(username));
        return client;
    }

    private async Task<Listener> ListenAsync(string username, bool joinTrip = true)
    {
        var token = await LoginAsync(username);
        var connection = new HubConnectionBuilder()
            .WithUrl(new Uri(_factory.Server.BaseAddress, "/hubs/tickets"), o =>
            {
                o.HttpMessageHandlerFactory = _ => _factory.Server.CreateHandler();
                o.Transports = Microsoft.AspNetCore.Http.Connections.HttpTransportType.LongPolling;
                o.AccessTokenProvider = () => Task.FromResult<string?>(token);
            })
            .Build();

        var listener = new Listener(connection);
        _connections.Add(connection);
        await connection.StartAsync();
        if (joinTrip) await connection.InvokeAsync("JoinTrip", _scheduleId, _travelDate);
        return listener;
    }

    private object SellBody(Guid seatId, string passenger = "Rahim Uddin") => new
    {
        scheduleId = _scheduleId, seatId, travelDate = _travelDate.ToString("yyyy-MM-dd"),
        passengerName = passenger, mobileNumber = "01712345678", fareAmount = 1200, paymentMethod = (int)PaymentMethod.Cash
    };

    [Fact]
    public async Task Hub_RejectsAnonymousConnections()
    {
        var connection = new HubConnectionBuilder()
            .WithUrl(new Uri(_factory.Server.BaseAddress, "/hubs/tickets"), o =>
            {
                o.HttpMessageHandlerFactory = _ => _factory.Server.CreateHandler();
                o.Transports = Microsoft.AspNetCore.Http.Connections.HttpTransportType.LongPolling;
            }).Build();
        _connections.Add(connection);

        var act = () => connection.StartAsync();
        await act.Should().ThrowAsync<HttpRequestException>();
    }

    [Fact]
    public async Task SaleByOneStaffMember_IsPushedToOtherStaffAndSeatMapViewers_ButNotLeakedToCustomers()
    {
        var staffB = await ListenAsync("it_staff_b");
        var customer = await ListenAsync("it_customer");
        var seller = await ClientAsync("it_staff_a");

        var sale = await seller.PostAsJsonAsync("/api/v1/booking/tickets", SellBody(_seatIds[0]));
        sale.StatusCode.Should().Be(HttpStatusCode.Created, await sale.Content.ReadAsStringAsync());

        var staffSeat = await staffB.NextAsync("seatStatusChanged");
        staffSeat.GetProperty("isSold").GetBoolean().Should().BeTrue();
        staffSeat.GetProperty("seatId").GetGuid().Should().Be(_seatIds[0]);

        var staffTicket = await staffB.NextAsync("ticketSold");
        staffTicket.GetProperty("passengerName").GetString().Should().Be("Rahim Uddin");

        // Customers watching the seat map see the seat flip, but never receive passenger data.
        var customerSeat = await customer.NextAsync("seatStatusChanged");
        customerSeat.GetProperty("isSold").GetBoolean().Should().BeTrue();
        customerSeat.TryGetProperty("passengerName", out _).Should().BeFalse();
        (await customer.NoEventAsync("ticketSold")).Should().BeTrue("passenger details must stay with staff");
    }

    [Fact]
    public async Task CancellingATicket_FreesTheSeatForEveryViewer()
    {
        var seller = await ClientAsync("it_staff_a");
        var sale = await seller.PostAsJsonAsync("/api/v1/booking/tickets", SellBody(_seatIds[1]));
        var ticket = await sale.Content.ReadFromJsonAsync<TicketShape>();

        var staffB = await ListenAsync("it_staff_b");
        var cancel = await seller.PostAsJsonAsync($"/api/v1/booking/tickets/{ticket!.Id}/cancel", new { reason = "Changed plans" });
        cancel.StatusCode.Should().Be(HttpStatusCode.OK, await cancel.Content.ReadAsStringAsync());

        var seat = await staffB.NextAsync("seatStatusChanged");
        seat.GetProperty("isSold").GetBoolean().Should().BeFalse();
        (await staffB.NextAsync("ticketCancelled")).GetProperty("status").ValueKind.Should().NotBe(System.Text.Json.JsonValueKind.Undefined);
    }

    [Fact]
    public async Task DoubleBooking_ReturnsConflict_AndBroadcastsOnlyTheWinningSale()
    {
        var staffB = await ListenAsync("it_staff_b");
        var a = await ClientAsync("it_staff_a");
        var b = await ClientAsync("it_staff_b");

        (await a.PostAsJsonAsync("/api/v1/booking/tickets", SellBody(_seatIds[2]))).StatusCode.Should().Be(HttpStatusCode.Created);
        (await b.PostAsJsonAsync("/api/v1/booking/tickets", SellBody(_seatIds[2], "Late Buyer"))).StatusCode.Should().Be(HttpStatusCode.Conflict);

        (await staffB.NextAsync("ticketSold")).GetProperty("passengerName").GetString().Should().Be("Rahim Uddin");
        (await staffB.NoEventAsync("ticketSold")).Should().BeTrue("the rejected sale must not be broadcast");
    }

    [Fact]
    public async Task AdminUploadedTemplate_IsUsedForTickets_AndLiveUpdatesOpenViews()
    {
        var admin = await ClientAsync("it_admin");
        var staff = await ClientAsync("it_staff_a");
        var viewer = await ListenAsync("it_staff_b", joinTrip: false);

        var sale = await staff.PostAsJsonAsync("/api/v1/booking/tickets", SellBody(_seatIds[3], "Karim Hossain"));
        var ticket = await sale.Content.ReadFromJsonAsync<TicketShape>();

        // No template yet: system-generated design.
        var before = await staff.GetStringAsync($"/api/v1/booking/tickets/{ticket!.Id}/print?autoPrint=false");
        before.Should().Contain("Official Travel Ticket").And.NotContain("class=\"bg\"");

        using var form = TemplateForm();
        var upload = await admin.PutAsync($"/api/v1/buses/{_busId}/ticket-template", form);
        upload.StatusCode.Should().Be(HttpStatusCode.OK, await upload.Content.ReadAsStringAsync());

        var changed = await viewer.NextAsync("ticketTemplateChanged");
        changed.GetProperty("busId").GetGuid().Should().Be(_busId);
        changed.GetProperty("hasTemplate").GetBoolean().Should().BeTrue();

        var after = await staff.GetStringAsync($"/api/v1/booking/tickets/{ticket.Id}/print?autoPrint=false");
        after.Should().Contain("class=\"bg\"").And.Contain("data:image/png;base64,").And.Contain("Karim Hossain").And.Contain(ticket.TicketNumber);
        after.Should().NotContain("window.print", "embedded previews must not auto-open the print dialog");

        var image = await staff.GetAsync($"/api/v1/buses/{_busId}/ticket-template/image");
        image.StatusCode.Should().Be(HttpStatusCode.OK);
        image.Content.Headers.ContentType!.MediaType.Should().Be("image/png");

        (await admin.DeleteAsync($"/api/v1/buses/{_busId}/ticket-template")).StatusCode.Should().Be(HttpStatusCode.NoContent);
        (await viewer.NextAsync("ticketTemplateChanged")).GetProperty("hasTemplate").GetBoolean().Should().BeFalse();
        (await staff.GetStringAsync($"/api/v1/booking/tickets/{ticket.Id}/print?autoPrint=false")).Should().NotContain("class=\"bg\"");

        // Re-uploading after a removal must work (soft-deleted row is revived, not duplicated).
        using var again = TemplateForm();
        (await admin.PutAsync($"/api/v1/buses/{_busId}/ticket-template", again)).StatusCode.Should().Be(HttpStatusCode.OK);
    }

    [Fact]
    public async Task TemplateUpload_RejectsFilesThatAreNotRealImages_AndNonAdmins()
    {
        var admin = await ClientAsync("it_admin");
        var staff = await ClientAsync("it_staff_a");

        using var fake = new MultipartFormDataContent();
        var bogus = new ByteArrayContent(System.Text.Encoding.UTF8.GetBytes("MZ-this-is-an-exe-not-a-png"));
        bogus.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        fake.Add(bogus, "file", "ticket.png");
        var rejected = await admin.PutAsync($"/api/v1/buses/{_busId}/ticket-template", fake);
        rejected.StatusCode.Should().Be(HttpStatusCode.BadRequest);

        using var form = TemplateForm();
        (await staff.PutAsync($"/api/v1/buses/{_busId}/ticket-template", form)).StatusCode.Should().Be(HttpStatusCode.Forbidden);
    }

    [Fact]
    public async Task PassengerNames_AreHtmlEncodedOnThePrintPage()
    {
        var staff = await ClientAsync("it_staff_a");
        var sale = await staff.PostAsJsonAsync("/api/v1/booking/tickets", SellBody(_seatIds[4], "<script>alert('x')</script>"));
        var ticket = await sale.Content.ReadFromJsonAsync<TicketShape>();

        var html = await staff.GetStringAsync($"/api/v1/booking/tickets/{ticket!.Id}/print?autoPrint=false");
        html.Should().Contain("&lt;script&gt;").And.NotContain("<script>alert");
    }

    private MultipartFormDataContent TemplateForm()
    {
        var form = new MultipartFormDataContent();
        var file = new ByteArrayContent(TinyPng);
        file.Headers.ContentType = new MediaTypeHeaderValue("image/png");
        form.Add(file, "file", "demo-ticket.png");
        return form;
    }

    private sealed record Tokens(string AccessToken);
    private sealed record TicketShape(Guid Id, string TicketNumber);

    private sealed class Listener
    {
        private readonly Channel<(string Name, System.Text.Json.JsonElement Payload)> _events = Channel.CreateUnbounded<(string, System.Text.Json.JsonElement)>();
        private readonly List<(string Name, System.Text.Json.JsonElement Payload)> _buffer = new();

        public Listener(HubConnection connection)
        {
            foreach (var name in new[] { "seatStatusChanged", "ticketSold", "ticketCancelled", "ticketTemplateChanged" })
            {
                var captured = name;
                connection.On<System.Text.Json.JsonElement>(captured, payload => _events.Writer.TryWrite((captured, payload.Clone())));
            }
        }

        public async Task<System.Text.Json.JsonElement> NextAsync(string name, int timeoutMs = 5000)
        {
            using var cts = new CancellationTokenSource(timeoutMs);
            while (true)
            {
                var hit = _buffer.FindIndex(e => e.Name == name);
                if (hit >= 0) { var e = _buffer[hit]; _buffer.RemoveAt(hit); return e.Payload; }
                try { _buffer.Add(await _events.Reader.ReadAsync(cts.Token)); }
                catch (OperationCanceledException) { throw new TimeoutException($"No \"{name}\" event arrived within {timeoutMs} ms."); }
            }
        }

        /// <summary>True when no further event of this name shows up shortly after the last assertion.</summary>
        public async Task<bool> NoEventAsync(string name, int waitMs = 600)
        {
            using var cts = new CancellationTokenSource(waitMs);
            try
            {
                while (true) _buffer.Add(await _events.Reader.ReadAsync(cts.Token));
            }
            catch (OperationCanceledException) { }
            return _buffer.All(e => e.Name != name);
        }
    }
}
