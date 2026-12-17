namespace Hub.Domain;

public enum Role { Employee, Analyst, ProjectOwner, ContributionReviewer, Administrator }
public enum Permission { Submit, Review, Assist, Publish, Audit, Confirm, Stats, Admin }

public sealed record RoleDefinition(Role Role, Permission[] Permissions);
public sealed record AccessCatalog(RoleDefinition[] Roles, Permission[] ExtraPermissions);

public static class Access
{
    public static readonly AccessCatalog Catalog = new(
        [
            new(Role.Employee, [Permission.Submit, Permission.Assist]),
            new(Role.Analyst, [Permission.Review]),
            new(Role.ProjectOwner, [Permission.Publish, Permission.Audit]),
            new(Role.ContributionReviewer, [Permission.Confirm]),
            new(Role.Administrator, [Permission.Admin]),
        ],
        [Permission.Stats]);

    // Each permission has exactly one source. This makes the existing members.roles array a
    // lossless persistence format even for a partial grant such as assist without submit.
    public static Role[] RolesFor(Permission[] permissions) => Catalog.Roles
        .Where(definition => definition.Permissions.Any(permissions.Contains))
        .Select(definition => definition.Role).ToArray();

    public static Permission[] Resolve(Role[] roles, Permission[]? excluded = null, Permission[]? extra = null)
    {
        excluded ??= [];
        extra ??= [];
        var assigned = Catalog.Roles.Where(definition => roles.Contains(definition.Role)).ToArray();
        Rules.Check(assigned.Length == roles.Distinct().Count());
        var defaults = assigned.SelectMany(definition => definition.Permissions).ToArray();
        Rules.Check(extra.All(Catalog.ExtraPermissions.Contains), "只能单独授予附加权限。");
        Rules.Check(excluded.All(defaults.Contains), "只能调整已选角色的权限。");
        Rules.Check(assigned.All(definition => definition.Permissions.Except(excluded).Any()),
            "每个角色至少保留一项权限，或取消选择该角色。");
        var permissions = defaults.Except(excluded).Union(extra).ToArray();
        Rules.Check(permissions.Length > 0, "请至少分配一个角色或一项附加权限。");
        return permissions;
    }
}
