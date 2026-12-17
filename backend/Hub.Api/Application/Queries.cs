using Hub.Domain;
using Hub.Infrastructure;

namespace Hub.Application;

public sealed class Queries(Database database, TimeProvider clock)
{
    public Task<Actor[]> People() => database.Transaction(db => db.Rows<Actor>(Session.ActorQuery + " ORDER BY a.id,m.id"));

    public Task<Download> Material(int actor, long id) => database.Transaction(async db =>
    {
        var me = await db.Member(actor);
        var file = await db.One<Download>("""
            SELECT f.name,f.payload FROM materials f JOIN leads l ON l.id=f.leadId
            WHERE f.id=@id AND l.area=@Area AND (l.author=@actor OR @review)
            """, new { id, me.Area, actor, review = me.Has(Permission.Review) });
        return file ?? throw new Fault("当前身份无权查看材料。", 403);
    });

    public Task<Snapshot> Read(int actor) => database.Transaction(async db =>
    {
        var today = DateOnly.FromDateTime(Rules.Beijing(clock));
        var me = await db.Member(actor);
        var review = me.Has(Permission.Review);
        var scope = new { me.Area, actor, review, audit = me.Has(Permission.Audit), confirm = me.Has(Permission.Confirm) };
        var members = await db.Rows<Actor>(Session.ActorQuery + " WHERE m.area=@Area ORDER BY m.id", scope);
        var leads = await db.Rows<Lead>("""
            SELECT * FROM leads WHERE area=@Area AND (@review OR author=@actor) ORDER BY created DESC,id DESC
            """, scope);
        var ids = leads.Select(l => l.Id).ToArray();
        var events = ids.Length == 0 ? [] : await db.Rows<EventItem>("""
            SELECT a.id,a.actor,a.kind,a.created,al.leadId,
            CASE WHEN @review THEN a.body WHEN a.kind='请求核实' THEN '已请协作人核实'
                WHEN a.kind='核实回复' THEN '已收到回复，等待研判'
                WHEN a.kind='转交' THEN '已变更经办人' ELSE a.body END AS body
            FROM activities a JOIN activity_leads al ON al.activityId=a.id WHERE al.leadId IN @ids
            ORDER BY a.created DESC,a.id DESC
            """, new { review, ids });
        var files = ids.Length == 0 ? [] : await db.Rows<FileInfoItem>(
            "SELECT id,leadId,name FROM materials WHERE leadId IN @ids", new { ids });
        var requests = await db.Rows<RequestItem>("""
            SELECT * FROM requests WHERE area=@Area AND (@review OR assignee=@actor) ORDER BY created DESC,id DESC
            """, scope);
        var linked = review ? await db.Rows<(int RequestId, int LeadId)>("""
            SELECT rl.requestId,rl.leadId FROM request_leads rl JOIN requests r ON rl.requestId=r.id WHERE r.area=@Area
            """, scope) : [];
        var lookup = linked.ToLookup(x => x.RequestId, x => x.LeadId);
        foreach (var request in requests) request.Ids = lookup[request.Id].ToArray();

        var projects = await db.Rows<Project>(
            "SELECT * FROM projects WHERE area=@Area ORDER BY created DESC,id DESC", scope);
        var claims = await db.Rows<Claim>("""
            SELECT c.* FROM claims c JOIN projects p ON c.projectId=p.id WHERE p.area=@Area
            AND (c.applicant=@actor OR @audit OR (@confirm AND c.status IN ('待复核','已认定','未认定')))
            ORDER BY c.updated DESC,c.id DESC
            """, scope);
        var claimIds = claims.Select(c => c.Id).ToArray();
        var evidence = claimIds.Length == 0 ? [] : await db.Rows<Evidence>("""
            SELECT e.*,l.customer,l.content,l.created FROM evidence e JOIN leads l ON e.leadId=l.id
            WHERE e.claimId IN @claimIds ORDER BY l.id
            """, new { claimIds });
        var decisions = claimIds.Length == 0 ? [] : await db.Rows<Decision>(
            "SELECT * FROM decisions WHERE claimId IN @claimIds ORDER BY created DESC,id DESC", new { claimIds });

        return new Snapshot(today, me, members, leads, events, files, requests, projects, claims, evidence,
            decisions, me.Has(Permission.Stats) ? await Stats(db, me.Area, today) : null, Access.Catalog);
    });

    private static async Task<Statistics> Stats(Session db, int area, DateOnly today)
    {
        var days = await db.Rows<DailyTotal>("""
            SELECT DATE(created) AS date, COUNT(*) total FROM leads WHERE area=@area GROUP BY DATE(created) ORDER BY date
            """, new { area });
        var stages = await db.Rows<StageTotal>("""
            SELECT stage AS status, total FROM (
                SELECT IF(status='待复看' AND reviewOn<=@today,'待研判',status) stage, COUNT(*) total
                FROM leads WHERE area=@area GROUP BY stage
            ) totals
            """, new { area, today });
        var counts = await db.One<(int Requests, int Applications, int Related, int Recognized)>("""
            SELECT (SELECT COUNT(*) FROM requests WHERE area=@area), COUNT(*),
              (SELECT COUNT(*) FROM evidence e JOIN claims c ON c.id=e.claimId JOIN projects p ON p.id=c.projectId
                WHERE p.area=@area AND e.related=1 AND c.status IN ('待复核','已认定','未认定')),
              COUNT(DISTINCT IF(c.status='已认定',c.applicant,NULL))
            FROM claims c JOIN projects p ON c.projectId=p.id WHERE p.area=@area
            """, new { area });
        return new Statistics(days, stages, counts.Requests, counts.Applications, counts.Related, counts.Recognized);
    }
}
