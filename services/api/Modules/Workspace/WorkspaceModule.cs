using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using Microsoft.Extensions.Options;
using Npgsql;
using NpgsqlTypes;
using PersonalOS.Api.Modules.Tasks;

namespace PersonalOS.Api.Modules.Workspace;

public sealed record WorkspaceOperation(string OperationId, string Action, long ExpectedRevision, JsonElement Payload);
public sealed record WorkspaceReceipt(string Outcome, long? Revision);
public static class WorkspaceModule
{
    private static readonly JsonSerializerOptions Json = new(JsonSerializerDefaults.Web) { UnmappedMemberHandling=JsonUnmappedMemberHandling.Disallow, MaxDepth=12 };
    public static IServiceCollection AddWorkspace(this IServiceCollection services) => services.AddSingleton<WorkspaceWriter>();
    public static IEndpointRouteBuilder MapWorkspace(this IEndpointRouteBuilder endpoints)
    {
        endpoints.MapGroup("/api/v1/workspace").AddEndpointFilter<TaskAccountFilter>()
            .MapPost("/{kind}/{id}/operations", Apply);
        var plans=endpoints.MapGroup("/api/v1/finance-plan").AddEndpointFilter<TaskAccountFilter>();
        plans.MapGet("",(HttpContext context,WorkspaceWriter writer)=>writer.FinancePlan(context,null));
        plans.MapPost("",(HttpContext context,WorkspaceWriter writer,WorkspaceWriter.PlanWrite update)=>writer.FinancePlan(context,update))
            .WithMetadata(new Microsoft.AspNetCore.Mvc.RequestSizeLimitAttribute(8388608));
        return endpoints;
    }
    public static bool Valid(string kind, WorkspaceOperation op)
    {
        if((kind is not ("note" or "project") && !DomainPayload.IsKind(kind) && kind!="taskPlan") || !Guid.TryParseExact(op.OperationId,"N",out var operation) || operation==Guid.Empty
            || op.Action is not ("create" or "update" or "delete")
            || (op.Action=="create" ? op.ExpectedRevision!=0 : op.ExpectedRevision<1)
            || op.Payload.ValueKind!=JsonValueKind.Object) return false;
        if(kind=="taskPlan") return op.Action=="update" && DomainPayload.Planning(op.Payload);
        var props=op.Payload.EnumerateObject().ToArray();
        if(op.Action=="delete") return kind!="assistant" && props.Length==0;
        if(DomainPayload.IsKind(kind)) return DomainPayload.Valid(kind,op.Payload);
        if(op.Payload.TryGetProperty("work",out var work)&&(kind!="project"||!WorkPayload.Valid("project",work)))return false;
        if(op.Payload.TryGetProperty("library",out var library)&&(kind!="note"||!NotePayload.Valid(library)))return false;
        if(props.Length!=props.Select(p=>p.Name).Distinct().Count())return false;
        props=props.Where(p=>p.Name!="work"&&p.Name!="library").ToArray();
        if(props.Length!=4 || props.Select(p=>p.Name).Distinct().Count()!=4
            || props.Any(p=>p.Name is not ("title" or "body" or "state" or "pinned"))) return false;
        if(op.Payload.GetProperty("title").ValueKind!=JsonValueKind.String || op.Payload.GetProperty("body").ValueKind!=JsonValueKind.String
            || op.Payload.GetProperty("state").ValueKind!=JsonValueKind.String || op.Payload.GetProperty("pinned").ValueKind is not (JsonValueKind.True or JsonValueKind.False)) return false;
        var title=op.Payload.GetProperty("title").GetString()!; var body=op.Payload.GetProperty("body").GetString()!;
        var state=op.Payload.GetProperty("state").GetString();var pinned=op.Payload.GetProperty("pinned").GetBoolean();
        try { var utf8=new UTF8Encoding(false,true); utf8.GetByteCount(title);utf8.GetByteCount(body); }
        catch(EncoderFallbackException) { return false; }
        return title.Length>0 && title==title.Trim() && title.EnumerateRunes().Count()<=200 && !title.Any(char.IsControl)
            && body.EnumerateRunes().Count()<=20000 && !body.Any(c=>char.IsControl(c) && c is not ('\n' or '\r' or '\t'))
            && (kind=="note" ? state=="active" : !pinned && state is "active" or "paused" or "done");
    }
    private static async Task<IResult> Apply(string kind,string id,HttpContext context,WorkspaceWriter writer)
    {
        if(context.Request.Query.Count!=0 || !Guid.TryParseExact(id,"N",out var entity) || entity==Guid.Empty
            || context.Request.ContentType?.Split(';')[0].Trim()!="application/json") return Invalid();
        WorkspaceOperation? op;
        try
        {
            // Bound actual bytes, including chunked requests, before parsing JSON.
            var maximum=kind=="assistant"?8*1024*1024:131072;var bytes=new byte[maximum+1];var count=0;
            while(count<bytes.Length) { var read=await context.Request.Body.ReadAsync(bytes.AsMemory(count),context.RequestAborted);if(read==0)break;count+=read; }
            if(count>maximum) return Invalid();
            op=JsonSerializer.Deserialize<WorkspaceOperation>(bytes.AsSpan(0,count),Json);
            if(op is null || !Valid(kind,op)) return Invalid();
        }
        catch(Exception e) when(e is JsonException or ArgumentException or InvalidOperationException) { return Invalid(); }
        try
        {
            var result=await writer.Apply(context.Features.Get<VerifiedTaskAccount>()!.Id,entity,kind,op,context.RequestAborted);
            return result.Outcome switch {
                "applied" or "replay" => Results.Ok(new { operationId=op.OperationId, id, kind, revision=result.Revision, replay=result.Outcome=="replay" }),
                "project_not_found" => Results.NotFound(new {code="task_project_not_found"}),
                "invalid" => Invalid(), "not_found" => Results.NotFound(new {code="workspace_not_found"}),
                "conflict" or "operation_conflict" => Results.Conflict(new {code="workspace_"+result.Outcome}),
                _ => Unavailable()
            };
        }
        catch(TaskStoreUnavailableException) { return Unavailable(); }
    }
    private static IResult Invalid()=>Results.BadRequest(new {code="invalid_workspace_write"});
    private static IResult Unavailable()=>Results.Json(new {code="workspace_store_unavailable"},statusCode:503);
}

public sealed partial class WorkspaceWriter : IAsyncDisposable
{
    private readonly NpgsqlDataSource? source;
    private readonly string project;
    public WorkspaceWriter(IOptions<CentralTaskWriterOptions> options)
    {
        project=options.Value.ProjectRef;
        if(options.Value.Provider=="PostgreSql") source=NpgsqlDataSource.Create(options.Value.ConnectionString());
    }
    public async ValueTask<WorkspaceReceipt> Apply(Guid account,Guid id,string kind,WorkspaceOperation op,CancellationToken cancellationToken)
    {
        if(source is null) throw new TaskStoreUnavailableException();
        if(account==Guid.Empty || id==Guid.Empty || !WorkspaceModule.Valid(kind,op)) return new("invalid",null);
        using var deadline=CancellationTokenSource.CreateLinkedTokenSource(cancellationToken);deadline.CancelAfter(TimeSpan.FromSeconds(8));var ct=deadline.Token;
        try
        {
            await using var connection=await source.OpenConnectionAsync(ct);
            await using var tx=await connection.BeginTransactionAsync(ct);
            await using(var setup=new NpgsqlCommand("SET LOCAL statement_timeout='5s'; SET LOCAL lock_timeout='1500ms'; SET LOCAL row_security=on",connection,tx)) await setup.ExecuteNonQueryAsync(ct);
            // These identifiers are selected from server constants, never from route text.
            var domain=DomainPayload.IsKind(kind);
            var plan=kind=="taskPlan";
            var entries=plan?"tasks":domain?"domain_records":"workspace_entries";
            var operations=plan?"task_plan_operations":domain?"domain_operations":"workspace_operations";
            var version=plan?9:domain?8:7;
            var migration=plan?"task_planning":domain?"domain_records":"workspace";
            var columnGuard=plan
                ? "NOT has_column_privilege(current_user,'metis.tasks','project_id','INSERT,UPDATE') AND NOT has_column_privilege(current_user,'metis.tasks','due_date','INSERT,UPDATE') AND NOT has_column_privilege(current_user,'metis.tasks','priority','INSERT,UPDATE')"
                : $"NOT has_any_column_privilege(current_user,'metis.{entries}','INSERT,UPDATE')";
            await using(var guard=new NpgsqlCommand($"""
                SELECT current_user='metis_writer' AND session_user='metis_writer'
                AND NOT r.rolsuper AND NOT r.rolbypassrls AND NOT r.rolcreaterole AND NOT r.rolcreatedb AND NOT r.rolreplication
                AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=r.oid)
                AND (SELECT count(*)=2 AND bool_and(c.relowner<>r.oid AND c.relrowsecurity AND c.relforcerowsecurity)
                    FROM pg_class c WHERE c.oid IN ('metis.{entries}'::regclass,'metis.{operations}'::regclass))
                AND NOT has_table_privilege(current_user,'metis.{entries}','INSERT,UPDATE,DELETE,TRUNCATE')
                AND {columnGuard}
                AND NOT has_table_privilege(current_user,'metis.{operations}','INSERT,UPDATE,DELETE,TRUNCATE')
                AND NOT has_any_column_privilege(current_user,'metis.{operations}','INSERT,UPDATE')
                AND EXISTS(SELECT 1 FROM metis.schema_migrations WHERE version={version} AND name='{migration}')
                AND EXISTS(SELECT 1 FROM metis.installation WHERE id=1 AND project_ref=$1)
                FROM pg_roles r WHERE r.rolname=current_user
                """,connection,tx))
            {
                guard.Parameters.AddWithValue(NpgsqlDbType.Text,project);
                if(await guard.ExecuteScalarAsync(ct) is not true)throw new TaskStoreUnavailableException();
            }
            if(kind=="assistant") {
                await using var assistantGuard=new NpgsqlCommand("SELECT EXISTS(SELECT 1 FROM metis.schema_migrations WHERE version=18 AND name='assistant')",connection,tx);
                if(await assistantGuard.ExecuteScalarAsync(ct) is not true)throw new TaskStoreUnavailableException();
            }
            if(kind=="automation") {
                await using var automationGuard=new NpgsqlCommand("SELECT EXISTS(SELECT 1 FROM metis.schema_migrations WHERE version=17 AND name='automations')",connection,tx);
                if(await automationGuard.ExecuteScalarAsync(ct) is not true)throw new TaskStoreUnavailableException();
            }
            if(kind is "file" or "folder") {
                await using var fileGuard=new NpgsqlCommand("SELECT EXISTS(SELECT 1 FROM metis.schema_migrations WHERE version=16 AND name='files')",connection,tx);
                if(await fileGuard.ExecuteScalarAsync(ct) is not true)throw new TaskStoreUnavailableException();
            }
            if(op.Payload.TryGetProperty("library",out _)) {
                await using var notesGuard=new NpgsqlCommand("SELECT EXISTS(SELECT 1 FROM metis.schema_migrations WHERE version=15 AND name='notes')",connection,tx);
                if(await notesGuard.ExecuteScalarAsync(ct) is not true)throw new TaskStoreUnavailableException();
            }
            if(kind=="installment" || (kind=="account" && op.Payload.TryGetProperty("card",out _))) {
                await using var cardsGuard=new NpgsqlCommand("SELECT EXISTS(SELECT 1 FROM metis.schema_migrations WHERE version=14 AND name='cards')",connection,tx);
                if(await cardsGuard.ExecuteScalarAsync(ct) is not true)throw new TaskStoreUnavailableException();
            }
            if(kind is "account" or "transfer" || op.Payload.TryGetProperty("book",out _)) {
                await using var moneyGuard=new NpgsqlCommand("SELECT EXISTS(SELECT 1 FROM metis.schema_migrations WHERE version=13 AND name='money')",connection,tx);
                if(await moneyGuard.ExecuteScalarAsync(ct) is not true)throw new TaskStoreUnavailableException();
            }
            if(kind is "practice" or "checkin") {
                await using var cadenceGuard=new NpgsqlCommand("SELECT EXISTS(SELECT 1 FROM metis.schema_migrations WHERE version=12 AND name='cadence')",connection,tx);
                if(await cadenceGuard.ExecuteScalarAsync(ct) is not true)throw new TaskStoreUnavailableException();
            }
            if(op.Payload.TryGetProperty("plan",out _)) {
                await using var planningGuard=new NpgsqlCommand("SELECT EXISTS(SELECT 1 FROM metis.schema_migrations WHERE version=11 AND name='calendar_goal_planning')",connection,tx);
                if(await planningGuard.ExecuteScalarAsync(ct) is not true)throw new TaskStoreUnavailableException();
            }
            if(op.Payload.TryGetProperty("work",out var workPayload)) {
                if(workPayload.TryGetProperty("taskPlan",out _)){
                    await using var guard=new NpgsqlCommand("SELECT EXISTS(SELECT 1 FROM metis.schema_migrations WHERE version=20 AND name='task_plans')",connection,tx);
                    if(await guard.ExecuteScalarAsync(ct) is not true)throw new TaskStoreUnavailableException();
                }
                await using var workGuard=new NpgsqlCommand("SELECT EXISTS(SELECT 1 FROM metis.schema_migrations WHERE version=10 AND name='work_management')",connection,tx);
                if(await workGuard.ExecuteScalarAsync(ct) is not true)throw new TaskStoreUnavailableException();
            }
            await using(var claims=new NpgsqlCommand("SELECT set_config('request.jwt.claims',$1,true)",connection,tx))
            {
                claims.Parameters.AddWithValue(NpgsqlDbType.Text,JsonSerializer.Serialize(new{sub=account.ToString(),role="authenticated",is_anonymous=false}));
                await claims.ExecuteScalarAsync(ct);
            }
            await using var command=new NpgsqlCommand(plan
                ? "SELECT outcome,applied_revision FROM metis.apply_task_plan($1,$2,$3,$4,$5,$6,$7)"
                : domain
                ? "SELECT outcome,applied_revision FROM metis.apply_domain_write($1,$2,$3,$4,$5,$6,$7)"
                : "SELECT outcome,applied_revision FROM metis.apply_workspace_write($1,$2,$3,$4,$5,$6,$7)",connection,tx);
            command.Parameters.AddWithValue(NpgsqlDbType.Uuid,account);command.Parameters.AddWithValue(NpgsqlDbType.Uuid,Guid.ParseExact(op.OperationId,"N"));
            command.Parameters.AddWithValue(NpgsqlDbType.Uuid,id);command.Parameters.AddWithValue(NpgsqlDbType.Text,kind);command.Parameters.AddWithValue(NpgsqlDbType.Text,op.Action);
            command.Parameters.AddWithValue(NpgsqlDbType.Bigint,op.ExpectedRevision);command.Parameters.AddWithValue(NpgsqlDbType.Jsonb,op.Payload.GetRawText());
            WorkspaceReceipt result;
            await using(var row=await command.ExecuteReaderAsync(ct)) {
                if(!await row.ReadAsync(ct))throw new TaskStoreUnavailableException();
                result=new(row.GetString(0),row.IsDBNull(1)?null:row.GetInt64(1));
            }
            await tx.CommitAsync(ct);return result;
        }
        catch(OperationCanceledException) when(cancellationToken.IsCancellationRequested) { throw; }
        catch(Exception e) when(e is NpgsqlException or TimeoutException or OperationCanceledException) { throw new TaskStoreUnavailableException(); }
    }
    public ValueTask DisposeAsync()=>source?.DisposeAsync() ?? ValueTask.CompletedTask;
}
