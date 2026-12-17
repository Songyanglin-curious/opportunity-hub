using System.Data;
using System.Text.Json;
using Dapper;
using MySqlConnector;
using Hub.Domain;

namespace Hub.Infrastructure;

public sealed class Database(string connectionString)
{
    static Database()
    {
        SqlMapper.AddTypeHandler(new DateHandler());
        SqlMapper.AddTypeHandler(new JsonHandler<Permission[]>());
        SqlMapper.AddTypeHandler(new JsonHandler<List<int>>());
    }

    // Writers must see the previous commit after waiting for the area lock. Readers need a consistent snapshot.
    public async Task<T> Transaction<T>(Func<Session, Task<T>> work, bool write = false)
    {
        await using var connection = new MySqlConnection(connectionString);
        await connection.OpenAsync();
        await using var tx = await connection.BeginTransactionAsync(
            write ? IsolationLevel.ReadCommitted : IsolationLevel.RepeatableRead);
        var result = await work(new Session(connection, tx));
        await tx.CommitAsync();
        return result;
    }

    private sealed class DateHandler : SqlMapper.TypeHandler<DateOnly>
    {
        public override DateOnly Parse(object value) => DateOnly.FromDateTime((DateTime)value);
        public override void SetValue(IDbDataParameter parameter, DateOnly value) =>
            parameter.Value = value.ToDateTime(TimeOnly.MinValue);
    }

    private sealed class JsonHandler<T> : SqlMapper.TypeHandler<T>
    {
        public override T Parse(object value) => JsonSerializer.Deserialize<T>((string)value, Wire.Json)!;
        public override void SetValue(IDbDataParameter parameter, T? value) =>
            parameter.Value = JsonSerializer.Serialize(value, Wire.Json);
    }
}

public sealed class Session(MySqlConnection connection, MySqlTransaction tx)
{
    public async Task<T[]> Rows<T>(string sql, object? args = null) =>
        (await connection.QueryAsync<T>(sql, args, tx)).ToArray();

    public Task<T?> One<T>(string sql, object? args = null) =>
        connection.QuerySingleOrDefaultAsync<T>(sql, args, tx);

    public Task<int> Execute(string sql, object args) => connection.ExecuteAsync(sql, args, tx);

    public Task<int> Insert(string sql, object args) =>
        connection.QuerySingleAsync<int>(sql + "; SELECT LAST_INSERT_ID()", args, tx);

    public const string ActorQuery = """
        SELECT m.id,m.area,m.name,m.primaryOwner,m.roles AS permissions,a.name AS areaName
        FROM members m JOIN areas a ON a.id=m.area
        """;

    public async Task<Actor> Member(int id, int? area = null)
    {
        var actor = await One<Actor>(ActorQuery + " WHERE m.id=@id", new { id });
        Rules.Check(actor != null && (area == null || area == actor.Area), "成员不在当前工作范围内。", 403);
        return actor;
    }
}
