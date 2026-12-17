namespace Hub.Domain;

public enum Operation { Close, Defer, Reopen, Assign, Ask, Tag }
public enum Step { Audit, Confirm }
public enum Verdict { Return, Accept, Reject }

public static class Status
{
    public const string Pending = "待研判", Checking = "核实中", Deferred = "待复看", Closed = "已办结";
    public const string Audit = "待初审", Confirm = "待复核", Returned = "待补充",
        Unrelated = "未关联", Recognized = "已认定", Declined = "未认定";
    public static readonly string[] Leads = [Pending, Checking, Deferred, Closed];
    public static readonly string[] Claims = [Audit, Confirm, Returned, Unrelated, Recognized, Declined];
}

public sealed class Actor
{
    public required int Id { get; init; }
    public required string Name { get; init; }
    public required int Area { get; init; }
    public required string AreaName { get; init; }
    public required Permission[] Permissions { get; init; }
    public Role[] Roles => Access.RolesFor(Permissions);
    public required int PrimaryOwner { get; init; }
    public bool Has(Permission permission) => Permissions.Contains(permission);
    public void Require(Permission permission) => Rules.Check(Has(permission), "当前身份无此操作权限。", 403);
}

public sealed class Lead
{
    public required int Id { get; init; }
    public required int Area { get; init; }
    public required int Author { get; init; }
    public required int Owner { get; init; }
    public required string Customer { get; init; }
    public required string Content { get; init; }
    public required string Background { get; init; }
    public required string Tags { get; init; }
    public required DateOnly Occurred { get; init; }
    public required DateTime Created { get; init; }
    public required string Status { get; init; }
    public required DateOnly? ReviewOn { get; init; }
    public required int Revision { get; init; }
}

public sealed class EventItem
{
    public required int Id { get; init; }
    public required int LeadId { get; init; }
    public required int Actor { get; init; }
    public required string Kind { get; init; }
    public required string Body { get; init; }
    public required DateTime Created { get; init; }
}

public sealed class RequestItem
{
    public required int Id { get; init; }
    public required int Area { get; init; }
    public required int Issuer { get; init; }
    public required int Assignee { get; init; }
    public required string Question { get; init; }
    public required string? Answer { get; init; }
    public required DateOnly Due { get; init; }
    public required DateTime Created { get; init; }
    public required DateTime? Replied { get; init; }
    public required int[] Ids { get; set; }
}

public sealed class Project
{
    public required int Id { get; init; }
    public required int Area { get; init; }
    public required int Publisher { get; init; }
    public required string Code { get; init; }
    public required string Name { get; init; }
    public required string Customer { get; init; }
    public required string Summary { get; init; }
    public required DateOnly Launched { get; init; }
    public required DateTime Created { get; init; }
}

public sealed class Claim
{
    public required int Id { get; init; }
    public required int ProjectId { get; init; }
    public required int Applicant { get; init; }
    public required string Reason { get; init; }
    public required int Revision { get; init; }
    public required string Status { get; init; }
    public required DateTime Created { get; init; }
    public required DateTime Updated { get; init; }
}

public sealed class Evidence
{
    public required int ClaimId { get; init; }
    public required int LeadId { get; init; }
    public required string Customer { get; init; }
    public required string Content { get; init; }
    public required DateTime Created { get; init; }
    public required int? Related { get; init; }
}

public sealed class Decision
{
    public required int Id { get; init; }
    public required int ClaimId { get; init; }
    public required int Actor { get; init; }
    public required string Outcome { get; init; }
    public required string Body { get; init; }
    public required List<int> EvidenceIds { get; init; }
    public required DateTime Created { get; init; }
}

public sealed class FileInfoItem
{
    public required int Id { get; init; }
    public required int LeadId { get; init; }
    public required string Name { get; init; }
}

public sealed class DailyTotal
{
    public required DateOnly Date { get; init; }
    public required int Total { get; init; }
}

public sealed class StageTotal
{
    public required string Status { get; init; }
    public required int Total { get; init; }
}

public sealed record Statistics(DailyTotal[] Days, StageTotal[] Stages, int Requests, int Applications, int Related, int Recognized);
public sealed record Snapshot(DateOnly Today, Actor Me, Actor[] Members, Lead[] Leads, EventItem[] Events,
    FileInfoItem[] Files, RequestItem[] Requests, Project[] Projects, Claim[] Claims, Evidence[] Evidence,
    Decision[] Decisions, Statistics? Stats, AccessCatalog Access);
public sealed record Download(string Name, byte[] Payload);
public sealed record ActionResult(int Id);
public sealed record ErrorResponse(string Message);
