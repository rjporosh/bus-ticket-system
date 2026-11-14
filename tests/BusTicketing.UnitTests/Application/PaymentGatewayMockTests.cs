using BusTicketing.Application.Common.Models;
using BusTicketing.Domain.Enums;
using BusTicketing.Infrastructure.Services;
using FluentAssertions;
using Microsoft.Extensions.Logging.Abstractions;
using Microsoft.Extensions.Options;
using NSubstitute;
using Xunit;

namespace BusTicketing.UnitTests.Application;

public class PaymentGatewayMockTests
{
    /// <summary>Payments.TransactionRef is varchar(50); the in-memory test database cannot enforce that, Postgres does.</summary>
    private const int TransactionRefColumnLength = 50;

    [Theory]
    [InlineData(PaymentMethod.MockCard)]
    [InlineData(PaymentMethod.MockMobileBanking)]
    public async Task MockReference_FitsTheDatabaseColumn(PaymentMethod method)
    {
        var gateway = new PaymentGatewayService(
            Options.Create(new PaymentGatewaySettings { Provider = "Mock" }),
            Substitute.For<IHttpClientFactory>(),
            NullLogger<PaymentGatewayService>.Instance);

        var result = await gateway.CreatePaymentAsync(Guid.NewGuid(), 500m, method, "01700000000");

        result.IsSuccess.Should().BeTrue();
        result.TransactionRef.Length.Should().BeLessThanOrEqualTo(TransactionRefColumnLength);
    }
}
