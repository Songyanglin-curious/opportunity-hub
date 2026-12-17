using System.Diagnostics.CodeAnalysis;
using System.Text.RegularExpressions;

namespace Hub.Domain;

public sealed class Fault(string message, int status = 400) : Exception(message)
{
    public int Status { get; } = status;
}

public static partial class Rules
{
    public const string Invalid = "请检查必填项、日期和内容长度。";
    public const int MaxFileBytes = 2 * 1024 * 1024;
    public const int MaxRequestBytes = 3 * 1024 * 1024;

    public static void Check([DoesNotReturnIf(false)] bool condition, string message = Invalid, int status = 400)
    {
        if (!condition) throw new Fault(message, status);
    }

    public static void Distinct(int[] ids) =>
        Check(ids.Distinct().Count() == ids.Length, "同一条线索不能重复选择。");

    private static string Text(string value, int max = 3000, bool optional = false)
    {
        var trimmed = value.Trim();
        Check(trimmed.Length <= max && (optional || trimmed.Length > 0));
        return trimmed;
    }

    private static bool Valid(Reference? item) => item is { Id: > 0, Revision: > 0 };
    private static bool Ids(int[] ids) => ids.Length <= 100 && ids.All(id => id > 0);

    [GeneratedRegex(@"\A[A-Za-z0-9+/]+={0,2}\z", RegexOptions.NonBacktracking)]
    private static partial Regex Base64Pattern();

    private static Material? Validate(Material? file)
    {
        if (file is null) return null;
        var name = Text(file.Name, 120);
        Check(!name.Any(c => c is '\\' or '/' or < ' '));
        Check(file.Base64.Length is > 0 and <= 2796204 && file.Base64.Length % 4 == 0 &&
            Base64Pattern().IsMatch(file.Base64));
        return file with { Name = name };
    }

    public static Command Validate(Command command) => command switch
    {
        Submit c => c with
        {
            Content = Text(c.Content),
            Customer = Text(c.Customer, 120, true),
            Background = Text(c.Background, 3000, true),
            Tags = Text(c.Tags, 200, true),
            Material = Validate(c.Material)
        },
        Append c when Valid(c.Lead) => c with { Body = Text(c.Body), Material = Validate(c.Material) },
        ProcessLeads c when c.Leads.Length is > 0 and <= 100 && c.Leads.All(Valid) && c.Target is null or > 0
            => c with { Body = Text(c.Body) },
        Reply c when c.Id > 0 => c with { Body = Text(c.Body) },
        Publish c => c with { Code = Text(c.Code, 50), Name = Text(c.Name, 120), Customer = Text(c.Customer, 120), Summary = Text(c.Summary) },
        Apply c when c.ProjectId > 0 && c.Revision is null or > 0 && c.Ids.Length > 0 && Ids(c.Ids)
            => c with { Reason = Text(c.Reason) },
        Judge c when Valid(c.Claim) && (c.Ids is null || Ids(c.Ids)) => c with { Body = Text(c.Body) },
        SetRoles c when c.Member > 0 && c.Roles.Length <= Access.Catalog.Roles.Length
            && c.ExcludedPermissions is null or { Length: <= 8 }
            && c.ExtraPermissions is null or { Length: <= 8 } => c,
        _ => throw new Fault(Invalid),
    };

    public static DateTime Beijing(TimeProvider clock)
    {
        var now = clock.GetUtcNow().ToOffset(TimeSpan.FromHours(8)).DateTime;
        // Match the second-precision DATETIME columns without rounding 23:59:59.999 up to tomorrow.
        return now.AddTicks(-(now.Ticks % TimeSpan.TicksPerSecond));
    }
}
