using System.Text.Json;
using Hub.Domain;
using Hub.Infrastructure;
using static Hub.Domain.Rules;

namespace Hub.Application;

internal static class Projects
{
    private static Task Record(Session db, int claim, int actor, string outcome, string body, int[] ids, DateTime now) =>
        db.Execute("""
            INSERT INTO decisions (claimId,actor,outcome,body,evidenceIds,created) VALUES (@claim,@actor,@outcome,@body,@json,@now)
            """, new { claim, actor, outcome, body, json = JsonSerializer.Serialize(ids), now });

    public static async Task<int> Publish(Session db, Actor me, Publish cmd, DateTime now)
    {
        me.Require(Permission.Publish);
        Check(cmd.Launched <= DateOnly.FromDateTime(now), "请在立项后公示。");
        var existing = await db.One<int?>("SELECT id FROM projects WHERE area=@Area AND code=@Code", new { me.Area, cmd.Code });
        Check(existing == null, "此项目编号已经公示。", 409);
        return await db.Insert("""
            INSERT INTO projects (area,publisher,code,name,customer,summary,launched,created)
            VALUES (@Area,@Id,@Code,@Name,@Customer,@Summary,@Launched,@now)
            """, new { me.Area, me.Id, cmd.Code, cmd.Name, cmd.Customer, cmd.Summary, cmd.Launched, now });
    }

    public static async Task<int> Apply(Session db, Actor me, Apply cmd, DateTime now)
    {
        me.Require(Permission.Submit);
        Distinct(cmd.Ids);
        var project = await db.One<int?>("SELECT id FROM projects WHERE id=@ProjectId AND area=@Area",
            new { cmd.ProjectId, me.Area });
        Check(project != null, "项目不在当前公示范围。", 403);
        var count = await db.One<int>("SELECT COUNT(*) FROM leads WHERE id IN @Ids AND author=@Id AND area=@Area",
            new { cmd.Ids, me.Id, me.Area });
        Check(count == cmd.Ids.Length, "只能引用本人提交的线索。", 403);
        var old = await db.One<Claim>("SELECT * FROM claims WHERE projectId=@ProjectId AND applicant=@Id FOR UPDATE",
            new { cmd.ProjectId, me.Id });
        int claim;
        if (old != null)
        {
            Check(old.Status == Status.Returned && cmd.Revision == old.Revision, "已提交过申请，请查看审核进度。", 409);
            claim = old.Id;
            await db.Execute("DELETE FROM evidence WHERE claimId=@claim", new { claim });
            await db.Execute("UPDATE claims SET revision=revision+1,status='待初审',reason=@Reason,updated=@now WHERE id=@claim",
                new { cmd.Reason, now, claim });
        }
        else
        {
            claim = await db.Insert("""
                INSERT INTO claims (projectId,applicant,reason,status,created,updated)
                VALUES (@ProjectId,@Id,@Reason,'待初审',@now,@now)
                """, new { cmd.ProjectId, me.Id, cmd.Reason, now });
        }
        await db.Execute("INSERT INTO evidence (claimId,leadId) VALUES (@claim,@id)", cmd.Ids.Select(id => new { claim, id }));
        await Record(db, claim, me.Id, old == null ? "发起申请" : "补充申请", cmd.Reason, cmd.Ids, now);
        return claim;
    }

    public static async Task<int> Judge(Session db, Actor me, Judge cmd, DateTime now)
    {
        var claim = await db.One<Claim>("""
            SELECT c.* FROM claims c JOIN projects p ON c.projectId=p.id WHERE c.id=@Id AND p.area=@Area FOR UPDATE
            """, new { cmd.Claim.Id, me.Area });
        Check(claim != null && claim.Applicant != me.Id, "不能审核本人的申请或范围外的记录。", 403);
        var audit = cmd.Step == Step.Audit;
        me.Require(audit ? Permission.Audit : Permission.Confirm);
        Check(claim.Revision == cmd.Claim.Revision && claim.Status == (audit ? Status.Audit : Status.Confirm),
            "审核环节已变化，请刷新后查看。", 409);

        var evidence = await db.Rows<(int LeadId, int? Related)>(
            "SELECT leadId,related FROM evidence WHERE claimId=@Id ORDER BY leadId", new { claim.Id });
        var ids = evidence.Where(e => e.Related == 1).Select(e => e.LeadId).ToArray();
        string status;
        if (cmd.Result == Verdict.Return)
        {
            status = Status.Returned;
        }
        else if (audit)
        {
            ids = cmd.Result == Verdict.Reject ? [] : cmd.Ids ?? [];
            Distinct(ids);
            Check(cmd.Result == Verdict.Reject || ids.Length > 0, "请勾选确认相关的线索。");
            Check(ids.All(id => evidence.Any(e => e.LeadId == id)), "申请没有包含所选线索。");
            await db.Execute("UPDATE evidence SET related=0 WHERE claimId=@Id", new { claim.Id });
            if (ids.Length > 0)
                await db.Execute("UPDATE evidence SET related=1 WHERE claimId=@Id AND leadId IN @ids", new { claim.Id, ids });
            status = ids.Length > 0 ? Status.Confirm : Status.Unrelated;
        }
        else
        {
            status = cmd.Result == Verdict.Accept ? Status.Recognized : Status.Declined;
        }
        await db.Execute("UPDATE claims SET status=@status,updated=@now,revision=revision+1 WHERE id=@Id",
            new { status, now, claim.Id });
        await Record(db, claim.Id, me.Id, status, cmd.Body, ids, now);
        return claim.Id;
    }
}
