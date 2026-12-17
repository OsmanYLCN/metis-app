using System.Text.Json;
using Npgsql;
using NpgsqlTypes;
using PersonalOS.Api.Modules.Tasks;

namespace PersonalOS.Api.Modules.Workspace;

public sealed partial class WorkspaceWriter
{
    public sealed record PlanWrite(long Expected, JsonElement Plan);

    public async Task<IResult> FinancePlan(HttpContext context, PlanWrite? update)
    {
        context.Response.Headers.CacheControl = "no-store";
        if (source is null) return Results.StatusCode(503);
        var owner = context.Features.Get<VerifiedTaskAccount>()!.Id;
        if (update is not null && (update.Expected < 0 || update.Plan.ValueKind != JsonValueKind.Object
            || !update.Plan.TryGetProperty("rules", out var rules) || rules.ValueKind != JsonValueKind.Array
            || !update.Plan.TryGetProperty("debts", out var debts) || debts.ValueKind != JsonValueKind.Array
            || !update.Plan.TryGetProperty("start", out var start) || start.ValueKind != JsonValueKind.String))
            return Results.BadRequest();
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(context.RequestAborted);
        timeout.CancelAfter(TimeSpan.FromSeconds(10));
        var ct = timeout.Token;
        try
        {
            await using var db = await source.OpenConnectionAsync(ct);
            await using var tx = await db.BeginTransactionAsync(ct);
            await using var check = new NpgsqlCommand("""
                SELECT current_user='metis_writer' AND session_user=current_user
                AND EXISTS(SELECT 1 FROM metis.installation WHERE id=1 AND project_ref=$1)
                AND EXISTS(SELECT 1 FROM metis.schema_migrations WHERE version=21 AND name='finance_plans')
                AND row_security_active('metis.finance_plans')
                """,db,tx);
            check.Parameters.AddWithValue(project);
            if (await check.ExecuteScalarAsync(ct) is not true) return Results.StatusCode(503);
            await using var claims = new NpgsqlCommand("SELECT set_config('request.jwt.claims',$1,true)",db,tx);
            claims.Parameters.AddWithValue(JsonSerializer.Serialize(new {sub=owner.ToString()}));
            await claims.ExecuteScalarAsync(ct);
            if (update is null)
            {
                await using var read = new NpgsqlCommand("SELECT revision,payload::text FROM metis.finance_plans WHERE owner_id=$1",db,tx);
                read.Parameters.AddWithValue(owner);
                await using var reader = await read.ExecuteReaderAsync(ct);
                if (!await reader.ReadAsync(ct)) return Results.Ok(new {revision=0,plan=(object?)null});
                return Results.Ok(new {revision=reader.GetInt64(0),plan=JsonSerializer.Deserialize<JsonElement>(reader.GetString(1))});
            }
            await using var write = new NpgsqlCommand(update.Expected==0
                ? "INSERT INTO metis.finance_plans(owner_id,payload,revision) VALUES($1,$2,1) ON CONFLICT DO NOTHING RETURNING revision"
                : "UPDATE metis.finance_plans SET payload=$2,revision=revision+1 WHERE owner_id=$1 AND revision=$3 RETURNING revision",db,tx);
            write.Parameters.AddWithValue(owner);
            write.Parameters.AddWithValue(NpgsqlDbType.Jsonb,update.Plan.GetRawText());
            if(update.Expected!=0) write.Parameters.AddWithValue(update.Expected);
            if(await write.ExecuteScalarAsync(ct) is not long revision) return Results.Conflict();
            await tx.CommitAsync(ct);
            return Results.Ok(new {revision});
        }
        catch(Exception e) when (e is NpgsqlException or TimeoutException or OperationCanceledException or JsonException)
        {
            return Results.StatusCode(503);
        }
    }
}
