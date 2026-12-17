using System.Text.Json.Serialization;

namespace Hub.Domain;

public sealed record Reference(int Id, int Revision);
public sealed record Material(string Name, string Base64);

[JsonPolymorphic(TypeDiscriminatorPropertyName = "type")]
[JsonDerivedType(typeof(Submit), "submit")]
[JsonDerivedType(typeof(Append), "append")]
[JsonDerivedType(typeof(ProcessLeads), "process")]
[JsonDerivedType(typeof(Reply), "reply")]
[JsonDerivedType(typeof(Publish), "publish")]
[JsonDerivedType(typeof(Apply), "apply")]
[JsonDerivedType(typeof(Judge), "judge")]
[JsonDerivedType(typeof(SetRoles), "roles")]
public abstract record Command;
public sealed record Submit(string Content, string Customer = "", string Background = "", string Tags = "",
    DateOnly? Occurred = null, Material? Material = null) : Command;
public sealed record Append(Reference Lead, string Body, Material? Material = null) : Command;
public sealed record ProcessLeads(Operation Op, Reference[] Leads, string Body, int? Target = null, DateOnly? Date = null) : Command;
public sealed record Reply(int Id, string Body) : Command;
public sealed record Publish(string Code, string Name, string Customer, string Summary, DateOnly Launched) : Command;
public sealed record Apply(int ProjectId, int[] Ids, string Reason, int? Revision = null) : Command;
public sealed record Judge(Reference Claim, Step Step, Verdict Result, string Body, int[]? Ids = null) : Command;
public sealed record SetRoles(int Member, Role[] Roles, Permission[]? ExcludedPermissions = null,
    Permission[]? ExtraPermissions = null) : Command;
