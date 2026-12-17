using System.Globalization;
using System.Text.Json;
using System.Text.RegularExpressions;
using Hub.Application;
using Hub.Domain;
using static Hub.Domain.Rules;

namespace Hub.Api;

internal static partial class Endpoints
{
    [GeneratedRegex(@"\A(?:[\da-f]{8}-[\da-f]{4}-[1-8][\da-f]{3}-[89ab][\da-f]{3}-[\da-f]{12}|00000000-0000-0000-0000-000000000000|ffffffff-ffff-ffff-ffff-ffffffffffff)\z", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Token();

    public static void MapHub(this WebApplication app, string instanceId)
    {
        var api = app.MapGroup("/api");
        api.MapMethods("/instance", ["HEAD"], (HttpContext context) =>
        {
            context.Response.Headers["X-Opportunity-Hub"] = instanceId;
            return Results.NoContent();
        }).WithName("Instance").Produces(204).Produces(403);
        api.MapGet("/people", (Queries queries) => queries.People()).WithName("People").Errors(403, 500);
        api.MapGet("/snapshot", (HttpContext context, Queries queries) => queries.Read(ActorId(context))).WithName("Snapshot").Errors(401, 403, 500);
        api.MapGet("/materials/{id:long}", Download).WithName("Material").Produces(200, contentType: "application/octet-stream").Errors(401, 403, 500);
        api.MapPost("/actions", Execute).WithName("Action").Accepts<Command>("application/json").Produces<ActionResult>().Errors(400, 401, 403, 409, 413, 500);
    }

    private static int ActorId(HttpContext context)
    {
        Check(double.TryParse(context.Request.Headers["X-Actor"], NumberStyles.Float, CultureInfo.InvariantCulture,
            out var value) && value is > 0 and <= 9007199254740991 && double.IsInteger(value),
            "请选择演示身份。", 401);
        // The previous HTTP boundary accepted safe integers. Values outside the database key range
        // cannot identify any member and must never be truncated to a different valid identity.
        Check(value <= int.MaxValue, context.Request.Path == "/api/actions" ?
            "未找到演示身份。" : "成员不在当前工作范围内。", 403);
        return (int)value;
    }

    private static async Task<IResult> Download(HttpContext context, long id, Queries queries)
    {
        var file = await queries.Material(ActorId(context), id);
        context.Response.Headers.ContentDisposition = "attachment; filename*=UTF-8''" + Uri.EscapeDataString(file.Name);
        return Results.Bytes(file.Payload, "application/octet-stream");
    }

    private static async Task<ActionResult> Execute(HttpContext context, Actions actions)
    {
        var actor = ActorId(context);
        var request = context.Request;
        var token = request.Headers["Idempotency-Key"].ToString();
        Check(Token().IsMatch(token), "缺少操作标识。");
        Check(request.ContentLength is null or <= MaxRequestBytes, "请求过大。", 413);
        JsonElement body;
        try
        {
            if (request.ContentLength.HasValue)
                body = await JsonSerializer.DeserializeAsync<JsonElement>(request.Body, cancellationToken: context.RequestAborted);
            else
                body = await ReadChunked(request, context.RequestAborted);
        }
        catch (JsonException) { throw new Fault("请求内容无法读取。"); }
        return new ActionResult(await actions.Execute(actor, Wire.Parse(body), token));
    }

    // Keep Kestrel's transport limit above the application limit so it can drain a rejected
    // request while delivering the JSON 413 response, including for chunked clients.
    private static async Task<JsonElement> ReadChunked(HttpRequest request, CancellationToken cancellation)
    {
        using var buffer = new MemoryStream();
        var block = new byte[16384];
        int count;
        while ((count = await request.Body.ReadAsync(block, cancellation)) > 0)
        {
            Check(buffer.Length + count <= MaxRequestBytes, "请求过大。", 413);
            buffer.Write(block, 0, count);
        }
        return JsonSerializer.Deserialize<JsonElement>(buffer.GetBuffer().AsSpan(0, (int)buffer.Length));
    }

    public static async Task Guard(HttpContext context, RequestDelegate next)
    {
        var response = context.Response;
        var request = context.Request;
        response.Headers.XContentTypeOptions = "nosniff";
        response.Headers.CacheControl = "no-store";
        response.Headers.ContentSecurityPolicy =
            "default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";
        try
        {
            var host = request.Host.Value;
            var port = context.Connection.LocalPort;
            Check(context.Connection.RemoteIpAddress is { } remote && System.Net.IPAddress.IsLoopback(remote),
                "仅限本机演示。", 403);
            Check(host == "127.0.0.1:" + port || host == "localhost:" + port, "仅限本机演示。", 403);
            if (request.Path.StartsWithSegments("/api"))
            {
                var origin = request.Headers.Origin.ToString();
                Check(origin.Length == 0 || origin == "http://" + host, "仅允许本机同源操作。", 403);
                Check(request.Headers["X-Hub"].ToString() == "demo", "请通过本机演示页面访问。", 403);
                // The previous client also posted JSON as plain text. Validate the body in Execute.
                if (request.Path == "/api/actions") request.ContentType = "application/json";
                var path = request.Path.Value!;
                var anonymous = (path == "/api/people" && HttpMethods.IsGet(request.Method)) ||
                    (path == "/api/instance" && HttpMethods.IsHead(request.Method));
                if (!anonymous) ActorId(context);
                // ASP.NET also matches different casing, trailing slashes and signed route integers.
                Check(path == path.ToLowerInvariant() && !path.EndsWith('/') &&
                    (!path.StartsWith("/api/materials/", StringComparison.Ordinal) ||
                        path["/api/materials/".Length..].All(char.IsAsciiDigit)), "操作不存在。", 404);
            }
            await next(context);
            if (!response.HasStarted && response.StatusCode is 404 or 405)
                throw new Fault(request.Path.StartsWithSegments("/api") ? "操作不存在。" : "页面不存在。", 404);
        }
        catch (Exception ex) when (!response.HasStarted && !context.RequestAborted.IsCancellationRequested)
        {
            var fault = ex switch
            {
                Fault f => f,
                BadHttpRequestException { StatusCode: 413 } => new Fault("请求过大。", 413),
                _ => new Fault("服务暂时不可用，请确认 MySQL 已启动并初始化。", 500),
            };
            if (fault.Status == 500)
                context.RequestServices.GetRequiredService<ILogger<Program>>().LogError("请求处理失败 {Error}", ex.GetType().Name);
            response.StatusCode = fault.Status;
            await response.WriteAsJsonAsync(new ErrorResponse(fault.Message));
        }
    }
}
