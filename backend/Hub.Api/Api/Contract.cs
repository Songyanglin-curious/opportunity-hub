using System.Text.Json.Nodes;
using Hub.Domain;
using Microsoft.AspNetCore.OpenApi;
using Microsoft.OpenApi;

namespace Hub.Api;

internal static class Contract
{
    public static void Configure(OpenApiOptions options)
    {
        options.AddSchemaTransformer((schema, context, _) =>
        {
            var type = context.JsonTypeInfo.Type;
            if (type.IsEnum) schema.Type = JsonSchemaType.String;
            if (schema.Properties == null) return Task.CompletedTask;
            if (type == typeof(Actor))
            {
                schema.Required!.Add("roles");
                ((OpenApiSchema)schema.Properties["roles"]).Type = JsonSchemaType.Array;
            }
            if (type.IsSubclassOf(typeof(Command)))
            {
                schema.Type = JsonSchemaType.Object;
                (schema.Required ??= new HashSet<string>()).Add("type");
                // The Node contract distinguishes missing input from explicit JSON null.
                foreach (var (name, value) in schema.Properties.ToArray())
                {
                    if (value is not OpenApiSchema field) continue;
                    field.Default = null;
                    if (field.Type.HasValue) field.Type &= ~JsonSchemaType.Null;
                }
            }
            if (schema.Properties.TryGetValue("status", out var state) && state is OpenApiSchema status)
                status.Enum = (type == typeof(Claim) ? Status.Claims : Status.Leads).Select(s => (JsonNode)JsonValue.Create(s)).ToList();

            foreach (var (name, value) in schema.Properties)
            {
                if (value is not OpenApiSchema field) continue;
                if (name is "created" or "updated" or "replied")
                {
                    field.Type = name == "replied" ? JsonSchemaType.String | JsonSchemaType.Null : JsonSchemaType.String;
                    field.Format = null;
                    field.Pattern = @"^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$";
                    field.Description = "北京时间";
                }
                if (type == typeof(SetRoles))
                {
                    if (name == "roles") field.MaxItems = Access.Catalog.Roles.Length;
                    if (name is "extraPermissions" or "excludedPermissions") field.MaxItems = 8;
                }
                if (name is "leads" or "ids" && type.IsSubclassOf(typeof(Command)))
                {
                    field.MaxItems = 100;
                    if (type != typeof(Judge)) field.MinItems = 1;
                }
                if (type == typeof(Material) && name == "base64")
                {
                    field.MaxLength = 2796204;
                    field.Description = "Base64，解码后不超过 2 MB";
                }
            }
            return Task.CompletedTask;
        });

        // Change the union only after ASP.NET has resolved all derived schema references.
        options.AddDocumentTransformer((doc, _, _) =>
        {
            var union = (OpenApiSchema)doc.Components!.Schemas![nameof(Command)];
            foreach (var variant in union.AnyOf!)
            {
                var fields = variant.Properties!;
                if (fields.ContainsKey("material"))
                    fields["material"] = new OpenApiSchemaReference(nameof(Material), doc);
            }
            union.OneOf = union.AnyOf;
            union.AnyOf = null;
            return Task.CompletedTask;
        });

        options.AddOperationTransformer((op, _, _) =>
        {
            op.Parameters ??= [];
            op.Parameters.Add(new OpenApiParameter
            {
                Name = "X-Hub",
                In = ParameterLocation.Header,
                Required = true,
                Schema = new OpenApiSchema { Type = JsonSchemaType.String, Enum = [JsonValue.Create("demo")] },
            });
            if (op.OperationId is not ("People" or "Instance"))
                op.Parameters.Add(new OpenApiParameter
                {
                    Name = "X-Actor",
                    In = ParameterLocation.Header,
                    Required = true,
                    Schema = new OpenApiSchema { Type = JsonSchemaType.Integer, Minimum = "1" },
                });
            if (op.OperationId == "Action")
                op.Parameters.Add(new OpenApiParameter
                {
                    Name = "Idempotency-Key",
                    In = ParameterLocation.Header,
                    Required = true,
                    Schema = new OpenApiSchema { Type = JsonSchemaType.String, Format = "uuid" },
                });
            if (op.OperationId == "Instance" && op.Responses!["204"] is OpenApiResponse probe)
                probe.Headers = new Dictionary<string, IOpenApiHeader>
                {
                    ["X-Opportunity-Hub"] = new OpenApiHeader
                    { Schema = new OpenApiSchema { Type = JsonSchemaType.String } }
                };
            if (op.OperationId == "Material" && op.Responses!["200"] is OpenApiResponse file)
            {
                file.Content = new Dictionary<string, OpenApiMediaType>
                {
                    ["application/octet-stream"] = new() { Schema = new OpenApiSchema { Type = JsonSchemaType.String, Format = "binary" } },
                };
                file.Headers = new Dictionary<string, IOpenApiHeader>
                {
                    ["Content-Disposition"] = new OpenApiHeader
                    { Schema = new OpenApiSchema { Type = JsonSchemaType.String } }
                };
            }
            return Task.CompletedTask;
        });
    }

    public static RouteHandlerBuilder Errors(this RouteHandlerBuilder endpoint, params int[] statuses)
    {
        foreach (var status in statuses) endpoint.Produces<ErrorResponse>(status);
        return endpoint;
    }
}
