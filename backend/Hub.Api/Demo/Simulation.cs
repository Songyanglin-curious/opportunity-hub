using System.Text.Json;
using Hub.Application;
using Hub.Domain;
using Hub.Infrastructure;
using MySqlConnector;
using static Hub.Domain.Role;

namespace Hub.Demo;

internal static class Simulation
{
    private static readonly Permission[] FullAccess = Access.Resolve(Enum.GetValues<Role>(), extra: [Permission.Stats]);
    private static readonly (string Name, Permission[] Permissions)[] East =
    [
        ("林知夏", FullAccess),
        ("许明远", Access.Resolve([Employee])),
        ("苏清禾", Access.Resolve([Employee], excluded: [Permission.Assist])),
        ("江一帆", Access.Resolve([Employee])),
        ("周予安", Access.Resolve([Analyst], extra: [Permission.Stats])),
        ("沈嘉禾", Access.Resolve([ProjectOwner])),
        ("贺云川", Access.Resolve([ContributionReviewer], extra: [Permission.Stats])),
        ("吴晓棠", Access.Resolve([Administrator])),
    ];
    private static readonly (string Name, Permission[] Permissions)[] West =
    [
        ("夏岚", FullAccess),
        ("许星河", Access.Resolve([Employee, ProjectOwner, ContributionReviewer], excluded: [Permission.Publish])),
    ];

    private static async Task<int[]> CreateArea(Session db, string name, (string Name, Permission[] Permissions)[] members)
    {
        int area;
        try { area = await db.Insert("INSERT INTO areas (name) VALUES (@name)", new { name }); }
        catch (MySqlException ex) when (ex.Number == 1062) { return []; }
        var users = new List<int>();
        foreach (var (person, permissions) in members)
        {
            users.Add(await db.Insert("""
                INSERT INTO members (area,name,roles,primaryOwner) VALUES (@area,@person,@json,@primary)
                """, new { area, person, json = JsonSerializer.Serialize(permissions, Wire.Json), primary = users.Count == 0 ? 1 : 0 }));
        }
        return users.ToArray();
    }

    // Adding the members and replaying all actions in one transaction prevents partial demos on restart.
    public static Task<bool> Run(Database database, string area, DateOnly today) => database.Transaction(async db =>
    {
        var users = await CreateArea(db, area, East);
        if (users.Length > 0) await Replay(db, users, today);
        await CreateArea(db, "西部协作区", West);
        return users.Length > 0;
    }, write: true);

    private static async Task Replay(Session db, int[] users, DateOnly today)
    {
        var (lead, a, b, helper, second, publisher, judge) =
            (users[0], users[1], users[2], users[3], users[4], users[5], users[6]);
        Task<int> Act(int actor, Command cmd, int offset, int hour = 10, int minute = 0) =>
            Actions.ApplyCommand(db, actor, Rules.Validate(cmd), Guid.NewGuid().ToString(),
                today.AddDays(offset).ToDateTime(new TimeOnly(hour, minute)));

        int[] offsets = [-34, -32, -28, -19, -17, -15, -14, -12, -11, -10, -9, -8, -7, -6, -5, -4, -4, -3, -3, -2, -2, -1, -1, 0];
        int[] authors = [a, b, a, lead, helper, b, a, helper, lead];
        string[] sources = ["现场交流", "客户回访", "方案交流会"];
        var ids = new List<int>();
        for (var i = 0; i < Observations.Items.Length; i++)
        {
            var (customer, title, description, tags) = Observations.Items[i];
            ids.Add(await Act(authors[i % authors.Length], new Submit(title + "\n" + description, customer,
                sources[i % sources.Length], tags), offsets[i], offsets[i] == 0 ? 0 : 9 + i % 9, offsets[i] == 0 ? 0 : 15));
        }

        async Task<int> Process(int[] indices, Operation op, string body, int day,
            int? actor = null, int? target = null, int? due = null)
        {
            var selected = indices.Select(i => ids[i]).ToArray();
            var refs = await db.Rows<Reference>("SELECT id,revision FROM leads WHERE id IN @selected ORDER BY id", new { selected });
            return await Act(actor ?? lead, new ProcessLeads(op, refs, body, target, due.HasValue ? today.AddDays(due.Value) : null),
                day, 17, 10);
        }

        var check = await Process([0, 1, 2], Operation.Ask, "请确认图纸校核、自动成图和维护报价是否属于同一次采购。", -27, lead, helper, -23);
        await Act(helper, new Reply(check, "客户确认三项同属一期建设，分别涉及校核、图形生成和三站点维护。"), -25);
        await Process([0, 1, 2], Operation.Close, "已由客户确认纳入同一建设计划，后续沟通由项目联系人负责。", -24);
        await Process([3], Operation.Defer, "预算评审后核实计量点数量。", -16, due: 0);
        await Process([4], Operation.Close, "已完成产品演示，客户采用现有版本的差异对比功能。", -14);
        await Process([5], Operation.Assign, "请结合巡检计划进一步了解现场情况。", -11, target: second);
        await Process([6], Operation.Close, "已转现有服务团队跟进，保留下一轮选址的交流记录。", -10);
        await Process([7, 16], Operation.Ask, "请确认现场采集终端能否离线保存定位与图片。", -3, lead, helper, 2);
        await Process([8], Operation.Defer, "等待设备台账接口的开放时间。", -9, due: 3);
        await Process([9], Operation.Ask, "请核实储能厂家能提供的协议版本和接口费用。", -6, second, lead, -1);
        await Process([10], Operation.Close, "客户已有专项治理计划，已提供资料。", -5);
        await Process([11], Operation.Ask, "请确认园区能够提供的历史负荷数据跨度。", -4, second, lead, 1);
        await Process([13], Operation.Assign, "请协助了解覆盖站点数量。", -3, target: second);
        await Process([14], Operation.Defer, "下月参照车辆班次表复看。", -3, due: 14);
        await Process([15], Operation.Close, "已转售后处理，原合同服务范围覆盖。", -3);
        await Process([17], Operation.Defer, "首批场站清单确认后继续跟进。", -2, due: 6);
        await Act(a, new Append(new Reference(ids[18], 1), "现场补充，试点范围为三个站点。"), -1);

        var project = await Act(publisher, new Publish("XM-001", "配网图形智能维护一期", Observations.Items[0].Customer,
            "三个站点的图纸校核、自动成图与存量图形维护。", today.AddDays(-12)), -11);
        var one = await Act(a, new Apply(project, [ids[0], ids[2]], "记录维护困难并补齐三站授权范围。"), -10);
        var two = await Act(b, new Apply(project, [ids[1]], "参与了成图调研。"), -9);
        foreach (var id in new[] { one, two })
        {
            await Act(publisher, new Judge(new Reference(id, 1), Step.Audit, Verdict.Accept, "与一期项目的采购范围一致。",
                id == one ? [ids[0], ids[2]] : [ids[1]]), -8);
            await Act(judge, new Judge(new Reference(id, 2), Step.Confirm, id == one ? Verdict.Accept : Verdict.Reject,
                id == one ? "提供了关键需求及采购范围，认定贡献。" : "线索相关，经核对未形成额外贡献。"), -6);
        }
        var p2 = await Act(publisher, new Publish("XM-002", "园区能源精细化管理", Observations.Items[3].Customer,
            "将厂区现有计量设备接入能耗分析平台。", today.AddDays(-5)), -4);
        await Act(lead, new Apply(p2, [ids[3]], "首次记录分厂房计量诉求。"), -3);
        var p3 = await Act(publisher, new Publish("XM-003", "设计成果在线比对平台", Observations.Items[4].Customer,
            "支持设计院跨版本的设备校核和图形差异定位。", today.AddDays(-3)), -2);
        await Act(helper, new Apply(p3, [ids[4]], "收集了图纸比对的使用场景。"), -1);
    }
}
