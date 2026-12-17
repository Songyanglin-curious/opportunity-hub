using System.Security.Cryptography;
using System.Text;
using MySqlConnector;

namespace Hub.Infrastructure;

public sealed record Settings(string Root, string ConnectionString, int Port, string InstanceId)
{
    public static string ProjectRoot()
    {
        for (var dir = new DirectoryInfo(AppContext.BaseDirectory); dir != null; dir = dir.Parent)
        {
            if (File.Exists(Path.Join(dir.FullName, "Hub.Api.csproj")))
                return Path.GetFullPath(Path.Join(dir.FullName, "..", ".."));
        }
        return Directory.GetCurrentDirectory();
    }

    public static Settings Read(string root)
    {
        var local = Path.Join(root, ".local", "mysql");
        var path = Path.Join(root, ".env");
        var automatic = !File.Exists(path);
        if (automatic) path = Path.Join(local, "local.env");
        var values = new Dictionary<string, string>();
        if (File.Exists(path))
        {
            foreach (var line in File.ReadLines(path))
            {
                var pair = line.Split('=', 2, StringSplitOptions.TrimEntries);
                if (pair.Length < 2 || pair[0].StartsWith('#')) continue;
                var value = pair[1];
                if (value.Length >= 2 && value[0] is '"' or '\'' && value.LastIndexOf(value[0]) > 0)
                    value = value[1..value.LastIndexOf(value[0])];
                else value = value.Split('#')[0].Trim();
                values[pair[0]] = value;
            }
        }
        string Get(string name) => Environment.GetEnvironmentVariable(name) ?? values.GetValueOrDefault(name) ?? "";
        string Required(string name) => Get(name) is { Length: > 0 } value ? value :
            throw new InvalidOperationException("缺少 MySQL 配置。请运行 pnpm db:local 或配置 .env。");
        int PortNumber(string name, int fallback)
        {
            if (Get(name).Length == 0) return fallback;
            if (int.TryParse(Get(name), out var n) && n is >= 1 and <= 65535) return n;
            throw new InvalidOperationException(name + " 必须是 1 到 65535 之间的整数。");
        }

        var key = Get("MYSQL_PUBLIC_KEY");
        if (key.Length == 0 && automatic) key = Path.Join(local, "data", "public_key.pem");
        var builder = new MySqlConnectionStringBuilder
        {
            Server = Required("MYSQL_HOST"),
            Port = (uint)PortNumber("MYSQL_PORT", 3306),
            UserID = Required("MYSQL_USER"),
            Password = Required("MYSQL_PASSWORD"),
            Database = Required("MYSQL_DATABASE"),
            MaximumPoolSize = 8,
            TreatTinyAsBoolean = false,
            ServerRsaPublicKeyFile = key.Length > 0 ? Path.GetFullPath(key, root) : "",
        };
        var target = string.Join('\0', root, builder.Server, builder.Port.ToString(), builder.Database, builder.UserID);
        var identity = Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(target)));
        return new Settings(root, builder.ConnectionString, PortNumber("PORT", 4173), identity);
    }
}
