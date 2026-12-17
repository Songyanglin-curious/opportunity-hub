using System.Globalization;
using System.Text.Json;
using System.Text.Json.Serialization;
using Hub.Domain;

namespace Hub;

public static class Wire
{
    public static readonly JsonSerializerOptions Json = Create();

    public static void Configure(JsonSerializerOptions options)
    {
        options.PropertyNameCaseInsensitive = false;
        options.RespectRequiredConstructorParameters = true;
        options.RespectNullableAnnotations = true;
        options.AllowOutOfOrderMetadataProperties = true;
        options.NumberHandling = JsonNumberHandling.Strict;
        options.Converters.Add(new JsonStringEnumConverter(JsonNamingPolicy.CamelCase, allowIntegerValues: false));
        options.Converters.Add(new Timestamp());
    }

    private static JsonSerializerOptions Create()
    {
        var options = new JsonSerializerOptions(JsonSerializerDefaults.Web);
        Configure(options);
        return options;
    }

    private sealed class Timestamp : JsonConverter<DateTime>
    {
        private const string Format = "yyyy-MM-dd HH:mm:ss";
        public override DateTime Read(ref Utf8JsonReader reader, Type type, JsonSerializerOptions options) =>
            DateTime.ParseExact(reader.GetString()!, Format, CultureInfo.InvariantCulture);
        public override void Write(Utf8JsonWriter writer, DateTime value, JsonSerializerOptions options) =>
            writer.WriteStringValue(value.ToString(Format, CultureInfo.InvariantCulture));
    }

    public static Command Parse(JsonElement element)
    {
        Rules.Check(element.ValueKind == JsonValueKind.Object &&
            element.TryGetProperty("type", out var kind) && kind.ValueKind == JsonValueKind.String);
        try
        {
            var command = element.Deserialize<Command>(Json)!;
            // Enum deserialization normally accepts different casing and comma-separated values.
            bool Exact(string key, object value) => element.GetProperty(key).DeepEqualsValue(value);
            bool Present(string key) => !element.TryGetProperty(key, out var p) || p.ValueKind != JsonValueKind.Null;
            Rules.Check(command switch
            {
                Submit => Present("occurred") && Present("material"),
                Append => Present("material"),
                ProcessLeads c => Exact("op", c.Op) && Present("target") && Present("date"),
                Apply => Present("revision"),
                Judge c => Exact("step", c.Step) && Exact("result", c.Result) && Present("ids"),
                SetRoles c => Exact("roles", c.Roles) &&
                    (c.ExcludedPermissions is null ? Present("excludedPermissions") : Exact("excludedPermissions", c.ExcludedPermissions)) &&
                    (c.ExtraPermissions is null ? Present("extraPermissions") : Exact("extraPermissions", c.ExtraPermissions)),
                _ => true,
            });
            return command;
        }
        catch (Exception e) when (e is JsonException or NotSupportedException)
        {
            throw new Fault(Rules.Invalid);
        }
    }

    private static bool DeepEqualsValue(this JsonElement element, object value) =>
        JsonElement.DeepEquals(element, JsonSerializer.SerializeToElement(value, Json));
}
