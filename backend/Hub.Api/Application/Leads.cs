using Hub.Domain;
using Hub.Infrastructure;
using static Hub.Domain.Rules;

namespace Hub.Application;

internal static class Leads
{
    private static async Task Record(Session db, int[] ids, int actor, string kind, string body, DateTime now)
    {
        var activity = await db.Insert("""
            INSERT INTO activities (actor,kind,body,created) VALUES (@actor,@kind,@body,@now)
            """, new { actor, kind, body, now });
        await db.Execute("INSERT INTO activity_leads VALUES (@activity,@id)", ids.Select(id => new { activity, id }));
    }

    private static async Task Attach(Session db, int id, Material? file)
    {
        if (file is null) return;
        var payload = Convert.FromBase64String(file.Base64);
        Check(payload.Length <= MaxFileBytes, "附件不能超过 2 MB。");
        await db.Execute("INSERT INTO materials (leadId,name,payload) VALUES (@id,@Name,@payload)", new { id, file.Name, payload });
    }

    private static async Task<Lead[]> Checked(Session db, int area, Reference[] references)
    {
        var ids = references.Select(r => r.Id).ToArray();
        Distinct(ids);
        var items = await db.Rows<Lead>("SELECT * FROM leads WHERE id IN @ids AND area=@area FOR UPDATE", new { ids, area });
        Check(items.Length == ids.Length, "线索不存在或不在当前范围内。", 403);
        var versions = references.ToDictionary(r => r.Id, r => r.Revision);
        Check(items.All(l => versions[l.Id] == l.Revision), "线索已更新，请刷新后重新选择。", 409);
        return items;
    }

    public static async Task<int> Submit(Session db, Actor me, Submit cmd, DateTime now)
    {
        me.Require(Permission.Submit);
        var day = DateOnly.FromDateTime(now);
        var occurred = cmd.Occurred ?? day;
        Check(occurred <= day, "获知日期不能晚于今天。");
        var owner = await db.One<int?>("SELECT id FROM members WHERE area=@Area AND primaryOwner=1 LIMIT 1", new { me.Area });
        Check(owner != null, "当前范围尚未配置收件人。");
        var id = await db.Insert("""
            INSERT INTO leads (area,author,owner,customer,content,background,tags,occurred,created,status)
            VALUES (@Area,@Id,@owner,@Customer,@Content,@Background,@Tags,@occurred,@now,'待研判')
            """, new { me.Area, me.Id, owner, cmd.Customer, cmd.Content, cmd.Background, cmd.Tags, occurred, now });
        await Attach(db, id, cmd.Material);
        await Record(db, [id], me.Id, "登记", "提交线索", now);
        return id;
    }

    public static async Task<int> Append(Session db, Actor me, Append cmd, DateTime now)
    {
        var lead = (await Checked(db, me.Area, [cmd.Lead])).Single();
        Check(lead.Author == me.Id || me.Has(Permission.Review), "仅提交人或研判人员可补充。", 403);
        await Record(db, [lead.Id], me.Id, "补充说明", cmd.Body, now);
        await Attach(db, lead.Id, cmd.Material);
        await db.Execute("UPDATE leads SET revision=revision+1 WHERE id=@Id", new { lead.Id });
        return lead.Id;
    }

    public static async Task<int> Reply(Session db, Actor me, Reply cmd, DateTime now)
    {
        me.Require(Permission.Assist);
        var request = await db.One<RequestItem>("SELECT * FROM requests WHERE id=@Id AND area=@Area FOR UPDATE",
            new { cmd.Id, me.Area });
        Check(request != null && request.Assignee == me.Id, "只能回复指派给自己的协作。", 403);
        Check(!request.Replied.HasValue, "此协作已经回复。", 409);
        var ids = await db.Rows<int>("SELECT leadId FROM request_leads WHERE requestId=@Id", new { cmd.Id });
        await db.Execute("UPDATE requests SET answer=@Body,replied=@now WHERE id=@Id", new { cmd.Body, now, cmd.Id });
        await db.Execute("UPDATE leads SET status='待研判',revision=revision+1 WHERE id IN @ids", new { ids });
        await Record(db, ids, me.Id, "核实回复", cmd.Body, now);
        return cmd.Id;
    }

    public static async Task<int> Process(Session db, Actor me, ProcessLeads cmd, DateTime now)
    {
        me.Require(Permission.Review);
        var items = await Checked(db, me.Area, cmd.Leads);
        var ids = items.Select(l => l.Id).ToArray();
        var day = DateOnly.FromDateTime(now);
        var result = ids[0];
        var body = cmd.Body;
        string kind;
        switch (cmd.Op)
        {
            case Operation.Tag:
                Check(body.Length <= 200, "标签过长。");
                await db.Execute("UPDATE leads SET tags=@body,revision=revision+1 WHERE id IN @ids", new { body, ids });
                kind = "设置标签";
                break;
            case Operation.Assign:
                Check(cmd.Target.HasValue, "请选择新的经办人。");
                var target = await db.Member(cmd.Target.Value, me.Area);
                target.Require(Permission.Review);
                Check(items.All(l => l.Status != Status.Closed), "请先重新开启已办结的线索。");
                await db.Execute("UPDATE leads SET owner=@Id,revision=revision+1 WHERE id IN @ids", new { target.Id, ids });
                body = $"转交给{target.Name} · {body}";
                kind = "转交";
                break;
            default:
                Check(items.All(l => cmd.Op == Operation.Reopen ? l.Status == Status.Closed :
                    l.Status is Status.Pending or Status.Deferred), "所选线索中有状态不符的记录，请检查核实请求或办结状态。", 409);
                (kind, var status) = cmd.Op switch
                {
                    Operation.Ask => ("请求核实", Status.Checking),
                    Operation.Defer => ("安排复看", Status.Deferred),
                    Operation.Close => ("办结", Status.Closed),
                    Operation.Reopen => ("重新开启", Status.Pending),
                    _ => throw new Fault(Invalid),
                };
                if (cmd.Op == Operation.Defer)
                {
                    Check(cmd.Date > day, "请选择未来的复看日期。");
                    body = $"{cmd.Date:yyyy-MM-dd} 复看 · {body}";
                }
                if (cmd.Op == Operation.Ask)
                {
                    Check(cmd.Target.HasValue && cmd.Date >= day, "请选择协作人和有效的答复期限。");
                    var assignee = await db.Member(cmd.Target.Value, me.Area);
                    assignee.Require(Permission.Assist);
                    result = await db.Insert("""
                        INSERT INTO requests (area,issuer,assignee,question,due,created)
                        VALUES (@Area,@Id,@Target,@body,@Date,@now)
                        """, new { me.Area, me.Id, cmd.Target, body, cmd.Date, now });
                    await db.Execute("INSERT INTO request_leads VALUES (@result,@id)", ids.Select(id => new { result, id }));
                    body = $"请{assignee.Name}在 {cmd.Date:yyyy-MM-dd} 前核实 · {body}";
                }
                var reviewOn = cmd.Op == Operation.Defer ? cmd.Date : null;
                await db.Execute("""
                    UPDATE leads SET status=@status,reviewOn=@reviewOn,owner=@Id,revision=revision+1 WHERE id IN @ids
                    """, new { status, reviewOn, me.Id, ids });
                break;
        }
        await Record(db, ids, me.Id, kind, body, now);
        return result;
    }
}
