using Hub.Domain;
using Xunit;

namespace Hub.Tests;

public class AccessTests
{
    [Fact]
    public void RolesAndExtraPermissionsPartitionAllEightPermissions()
    {
        var catalog = Access.Catalog;
        Assert.Equal(5, catalog.Roles.Length);
        Assert.Equal(Enum.GetValues<Role>(), catalog.Roles.Select(d => d.Role));
        Assert.Equal(new[] { Permission.Stats }, catalog.ExtraPermissions);
        var entries = catalog.Roles.SelectMany(d => d.Permissions).Concat(catalog.ExtraPermissions);
        Assert.Equal(Enum.GetValues<Permission>(), entries.Order());
        Assert.Equal(new[] { Permission.Admin }, Access.Resolve([Role.Administrator]));
        Assert.Equal(new[] { Permission.Submit, Permission.Assist }, Access.Resolve([Role.Employee]));
        Assert.Equal(new[] { Permission.Review }, Access.Resolve([Role.Analyst]));
        Assert.Equal(new[] { Permission.Publish, Permission.Audit }, Access.Resolve([Role.ProjectOwner]));
        Assert.Equal(new[] { Permission.Confirm }, Access.Resolve([Role.ContributionReviewer]));
    }

    [Fact]
    public void EveryLegacyPermissionSetIsLosslessIncludingPartialRoles()
    {
        var permissions = Enum.GetValues<Permission>();
        for (var mask = 1; mask < (1 << permissions.Length); mask++)
        {
            var granted = permissions.Where(p => (mask & (1 << (int)p)) != 0).ToArray();
            var roles = Access.RolesFor(granted);
            var defaults = Access.Catalog.Roles.Where(r => roles.Contains(r.Role)).SelectMany(r => r.Permissions);
            var excluded = defaults.Except(granted).ToArray();
            var extra = granted.Intersect(Access.Catalog.ExtraPermissions).ToArray();
            var actual = Access.Resolve(roles, excluded, extra);
            Assert.Equal(granted, actual.Order());
            Assert.Equal(roles, Access.RolesFor(actual));
        }
    }

    [Fact]
    public void RejectsOutOfScopeOverridesAndEmptyAssignments()
    {
        Assert.Throws<Fault>(() => Access.Resolve([]));
        Assert.Throws<Fault>(() => Access.Resolve([Role.Employee], extra: [Permission.Admin]));
        Assert.Throws<Fault>(() => Access.Resolve([Role.ProjectOwner], excluded: [Permission.Submit]));
        Assert.Throws<Fault>(() => Access.Resolve([Role.ProjectOwner], excluded: [Permission.Audit, Permission.Publish]));
        Assert.Throws<Fault>(() => Access.Resolve([(Role)99]));
    }
}
