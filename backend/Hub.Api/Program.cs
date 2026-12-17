using System.Net;
using Hub;
using Hub.Api;
using Hub.Application;
using Hub.Domain;
using Hub.Infrastructure;
using Microsoft.AspNetCore.Connections;
using Microsoft.Extensions.FileProviders;

Console.OutputEncoding = new System.Text.UTF8Encoding(false);
try
{
    var root = Settings.ProjectRoot();
    var export = args is ["--export" or "--check", _];
    var settings = export ? new Settings(root, "", 0, "") : Settings.Read(root);
    if (args.FirstOrDefault() == "--simulate")
    {
        var area = args.ElementAtOrDefault(1)?.Trim();
        var created = await Hub.Demo.Simulation.Run(new Database(settings.ConnectionString),
            string.IsNullOrEmpty(area) ? "东部协作区" : area, DateOnly.FromDateTime(Rules.Beijing(TimeProvider.System)));
        Console.WriteLine(created ? "演示角色已完成业务操作。" : "已有同名工作范围，保留现有记录。");
        return 0;
    }
    var builder = WebApplication.CreateBuilder();
    builder.Logging.SetMinimumLevel(LogLevel.Warning);
    builder.Logging.AddFilter("Microsoft.Extensions.Hosting.Internal.Host", LogLevel.None);
    builder.WebHost.ConfigureKestrel(server =>
    {
        server.Listen(IPAddress.Loopback, settings.Port);
        server.AddServerHeader = false;
    });
    builder.Services.ConfigureHttpJsonOptions(o => Wire.Configure(o.SerializerOptions));
    builder.Services.AddOpenApi(Contract.Configure);
    builder.Services.AddSingleton(new Database(settings.ConnectionString));
    builder.Services.AddSingleton(TimeProvider.System);
    builder.Services.AddScoped<Queries>();
    builder.Services.AddScoped<Actions>();
    await using var app = builder.Build();
    app.Use(Endpoints.Guard);
    app.UseRouting();
    var dist = Path.Join(root, "frontend", "dist");
    if (Directory.Exists(dist))
    {
        var files = new PhysicalFileProvider(dist);
        app.UseDefaultFiles(new DefaultFilesOptions { FileProvider = files });
        app.UseStaticFiles(new StaticFileOptions { FileProvider = files });
    }
    app.MapOpenApi();
    app.MapHub(settings.InstanceId);
    if (export)
    {
        await app.StartAsync();
        await using var scope = app.Services.CreateAsyncScope();
        var provider = scope.ServiceProvider.GetRequiredKeyedService<Microsoft.AspNetCore.OpenApi.IOpenApiDocumentProvider>("v1");
        var doc = await provider.GetOpenApiDocumentAsync(CancellationToken.None);
        doc.Servers?.Clear();
        using var writer = new StringWriter();
        doc.SerializeAsV31(new Microsoft.OpenApi.OpenApiJsonWriter(writer));
        await app.StopAsync();
        var json = writer.ToString().ReplaceLineEndings("\n") + "\n";
        if (args[0] == "--export") await File.WriteAllTextAsync(args[1], json);
        else if (!File.Exists(args[1]) || (await File.ReadAllTextAsync(args[1])).ReplaceLineEndings("\n") != json)
            throw new InvalidOperationException("OpenAPI 已变化，请运行 pnpm contract:generate 并检查差异。");
        return 0;
    }
    var url = "http://127.0.0.1:" + settings.Port;
    try { await app.StartAsync(); }
    catch (IOException ex) when (ex.InnerException is AddressInUseException)
    {
        if (await SameInstance(url, settings.InstanceId))
        {
            Console.WriteLine("商机汇已在运行，直接打开 " + url);
            return 0;
        }
        Console.Error.WriteLine($"端口 {settings.Port} 已占用，无法确认是当前商机汇实例。请换用空闲的 PORT 后运行 pnpm start。");
        return 1;
    }
    Console.WriteLine("商机汇本机演示 " + url);
    await app.WaitForShutdownAsync();
    return 0;
}
catch (Exception ex)
{
    Console.Error.WriteLine("启动失败。" + ex.Message);
    return 1;
}

static async Task<bool> SameInstance(string url, string id)
{
    using var client = new HttpClient(new HttpClientHandler { AllowAutoRedirect = false, UseProxy = false })
    {
        Timeout = TimeSpan.FromMilliseconds(1500),
    };
    using var request = new HttpRequestMessage(HttpMethod.Head, url + "/api/instance");
    request.Headers.Add("X-Hub", "demo");
    try
    {
        using var response = await client.SendAsync(request);
        return response.StatusCode == HttpStatusCode.NoContent &&
            response.Headers.TryGetValues("X-Opportunity-Hub", out var values) && values.SequenceEqual([id]);
    }
    catch (Exception e) when (e is HttpRequestException or OperationCanceledException) { return false; }
}
