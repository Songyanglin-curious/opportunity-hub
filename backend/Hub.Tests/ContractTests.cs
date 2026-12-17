using System.Text.Json;
using Hub.Domain;
using Xunit;

namespace Hub.Tests;

public sealed class ContractTests
{
    private static Command Parse(string json)
    {
        using var document = JsonDocument.Parse(json);
        return Rules.Validate(Wire.Parse(document.RootElement));
    }

    [Theory]
    [InlineData("{}")]
    [InlineData("null")]
    [InlineData("""{"type":"submit","content":"   "}""")]
    [InlineData("""{"type":"submit","content":"x","material":null}""")]
    [InlineData("""{"type":"submit","content":"x","occurred":"2026-02-29"}""")]
    [InlineData("""{"type":"submit","content":"x","customer":null}""")]
    [InlineData("""{"type":"submit","content":"x","material":{"name":"../x","base64":"MQ=="}}""")]
    [InlineData("""{"type":"append","lead":{"id":1},"body":"x"}""")]
    [InlineData("""{"type":"reply","id":"1","body":"x"}""")]
    [InlineData("""{"type":"process","leads":[null],"op":"tag","body":"x"}""")]
    [InlineData("""{"type":"process","leads":[{"id":1,"revision":1}],"body":"x"}""")]
    [InlineData("""{"type":"roles","roles":["Review"],"member":1}""")]
    [InlineData("""{"type":"roles","roles":[1],"member":1}""")]
    [InlineData("""{"type":"roles","roles":["review,admin"],"member":1}""")]
    [InlineData("""{"type":"apply","projectId":1,"ids":[],"reason":"x"}""")]
    [InlineData("""{"type":"publish","name":"x","code":"x","customer":"x","summary":"x"}""")]
    [InlineData("""{"type":"judge","step":"audit","claim":{"id":1,"revision":1},"body":"x"}""")]
    public void InvalidCommandReturnsValidationError(string json)
    {
        var error = Assert.Throws<Fault>(() => Parse(json));
        Assert.Equal(400, error.Status);
        Assert.Equal(Rules.Invalid, error.Message);
    }

    [Fact]
    public void DiscriminatorCanFollowPropertiesAndOptionalFieldsCanBeOmitted()
    {
        var command = Assert.IsType<Submit>(Parse("""{"content":"  线索  ","type":"submit","ignored":1}"""));
        Assert.Equal("线索", command.Content);
        Assert.Equal("", command.Customer);
        Assert.Null(command.Material);
    }

    [Fact]
    public void BatchLimitIsOneHundred()
    {
        var refs = Enumerable.Range(1, 100).Select(id => new Reference(id, 1)).ToArray();
        var command = new ProcessLeads(Operation.Close, refs, "答复");
        Assert.Equal(command, Rules.Validate(command));
        Assert.Throws<Fault>(() => Rules.Validate(command with { Leads = [.. refs, new Reference(101, 1)] }));
    }

    [Theory]
    [InlineData(15, 59, "2026-12-31 23:59:00")]
    [InlineData(16, 0, "2027-01-01 00:00:00")]
    public void BeijingDayBoundaryIsIndependentOfServerTimeZone(int hour, int minute, string expected)
    {
        var clock = new FixedClock(new DateTimeOffset(2026, 12, 31, hour, minute, 0, TimeSpan.Zero));
        Assert.Equal("\"" + expected + "\"", JsonSerializer.Serialize(Rules.Beijing(clock), Wire.Json));
    }

    [Fact]
    public void LastMillisecondBelongsToTheCurrentDay()
    {
        var clock = new FixedClock(new DateTimeOffset(2026, 12, 31, 15, 59, 59, 999, TimeSpan.Zero));
        Assert.Equal(new DateTime(2026, 12, 31, 23, 59, 59), Rules.Beijing(clock));
    }

    private sealed class FixedClock(DateTimeOffset value) : TimeProvider
    {
        public override DateTimeOffset GetUtcNow() => value;
    }
}
