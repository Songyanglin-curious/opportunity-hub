using System.Text.Json;
using Hub.Domain;
using Hub.Infrastructure;
using static Hub.Domain.Rules;

namespace Hub.Application;

public sealed class Actions(Database database, TimeProvider clock)
{
    public Task<int> Execute(int actor, Command input, string token)
    {
        var command = Validate(input);
        var now = Beijing(clock);
        return database.Transaction(db => ApplyCommand(db, actor, command, token, now), write: true);
    }

    internal static async Task<int> ApplyCommand(Session db, int actor, Command command, string token, DateTime now)
    {
        var area = await db.One<int?>("""
            SELECT id FROM areas WHERE id=(SELECT area FROM members WHERE id=@actor) FOR UPDATE
            """, new { actor });
        Check(area != null, "未找到演示身份。", 403);
        var me = await db.Member(actor);
        var prior = await db.One<int?>("SELECT resultId FROM receipts WHERE actor=@actor AND token=@token",
            new { actor, token });
        if (prior.HasValue) return prior.Value;

        var id = command switch
        {
            Submit cmd => await Leads.Submit(db, me, cmd, now),
            Append cmd => await Leads.Append(db, me, cmd, now),
            Reply cmd => await Leads.Reply(db, me, cmd, now),
            ProcessLeads cmd => await Leads.Process(db, me, cmd, now),
            SetRoles cmd => await AssignRoles(db, me, cmd),
            Publish cmd => await Projects.Publish(db, me, cmd, now),
            Apply cmd => await Projects.Apply(db, me, cmd, now),
            Judge cmd => await Projects.Judge(db, me, cmd, now),
            _ => throw new Fault(Invalid),
        };
        await db.Execute("INSERT INTO receipts (actor,token,resultId) VALUES (@actor,@token,@id)", new { actor, token, id });
        return id;
    }

    private static async Task<int> AssignRoles(Session db, Actor me, SetRoles cmd)
    {
        me.Require(Permission.Admin);
        var who = await db.Member(cmd.Member, me.Area);
        var permissions = Access.Resolve(cmd.Roles, cmd.ExcludedPermissions, cmd.ExtraPermissions);
        Check(who.Id != me.Id || permissions.Contains(Permission.Admin), "请保留自己的管理权限。");
        if (!permissions.Contains(Permission.Review))
        {
            Check(who.PrimaryOwner == 0, "默认收件人需要保留研判权限。");
            var pending = await db.One<int?>("SELECT id FROM leads WHERE owner=@Id AND status<>'已办结' LIMIT 1", new { who.Id });
            Check(pending == null, "请先转交该成员尚未办结的线索。");
        }
        if (!permissions.Contains(Permission.Assist))
        {
            var pending = await db.One<int?>("SELECT id FROM requests WHERE assignee=@Id AND replied IS NULL LIMIT 1", new { who.Id });
            Check(pending == null, "请先完成该成员的协作待办。");
        }
        await db.Execute("UPDATE members SET roles=@json WHERE id=@Id", new { json = JsonSerializer.Serialize(permissions, Wire.Json), who.Id });
        return who.Id;
    }
}
