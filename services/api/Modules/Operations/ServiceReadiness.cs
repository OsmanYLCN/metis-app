using Microsoft.Extensions.Options;
using Npgsql;
using System.Net.Sockets;
using System.Security.Authentication;
using System.Security.Cryptography;
using System.Text.Json.Serialization;
using PersonalOS.Api.Modules.Files;
using PersonalOS.Api.Modules.Tasks;

namespace PersonalOS.Api.Modules.Operations;

public static class ServiceReadiness
{
    // 19, 22, 23 replace validators in place. 24 adds session functions.
    // Do not require migration rows that the project never created.
    public const string ReaderSql = """
        SELECT EXISTS (SELECT 1 FROM metis.installation WHERE id=1 AND project_ref=@project)
          AND (SELECT count(DISTINCT version)=20 FROM metis.schema_migrations
               WHERE version BETWEEN 1 AND 18 OR version IN (20,21))
          AND position('reminder' in pg_get_functiondef('metis.valid_calendar_goal_plan(text,jsonb,jsonb)'::regprocedure))>0
          AND position('personal' in pg_get_functiondef('metis.valid_assistant_payload(jsonb)'::regprocedure))>0
          AND position('billDue' in pg_get_functiondef('metis.valid_automation_payload(jsonb)'::regprocedure))>0
          AND has_function_privilege(current_user,'metis.session_allowed(uuid,uuid,text)','EXECUTE')
          AND has_function_privilege('authenticated','public.metis_my_sessions()','EXECUTE')
          AND has_function_privilege('authenticated','public.metis_end_session(uuid)','EXECUTE')
          AND has_function_privilege('authenticated','public.metis_delete_account(text)','EXECUTE')
        """;
    public const string WriterSql = """
        SELECT has_function_privilege(current_user,'metis.apply_workspace_write(uuid,uuid,uuid,text,text,bigint,jsonb)','EXECUTE')
          AND has_function_privilege(current_user,'metis.apply_task_plan(uuid,uuid,uuid,text,text,bigint,jsonb)','EXECUTE')
        """;
    // Release logs are shared. Never serialize database errors, connection strings or queries.
    private static string FailureCode(Exception error)
    {
        for (Exception? cause = error; cause != null; cause = cause.InnerException)
        {
            switch (cause)
            {
                case PostgresException pg:
                    return pg.SqlState switch
                    {
                        "28P01" or "28000" => "authentication",
                        "42501" => "permission",
                        "42883" or "42P01" or "3F000" => "schema",
                        "53300" => "connection_limit",
                        _ => "database"
                    };
                case AuthenticationException or CryptographicException: return "tls";
                case FileNotFoundException or DirectoryNotFoundException: return "file_missing";
                case TimeoutException or OperationCanceledException: return "timeout";
                case SocketException socket:
                    return socket.SocketErrorCode is SocketError.HostNotFound or SocketError.NoData
                        ? "dns" : "network";
            }
        }
        return "unknown";
    }

    private static async Task<string?> CheckDb(Func<string> connection,string role,string? project,CancellationToken ct)
    {
        try { return await VerifyDb(connection(), role, project, ct); }
        catch (Exception error) when (!ct.IsCancellationRequested) { return FailureCode(error); }
    }

    private static async Task<string?> VerifyDb(string connection,string role,string? project,CancellationToken ct)
    {
        await using var db=new NpgsqlConnection(connection);
        await db.OpenAsync(ct);
        await using var tx=await db.BeginTransactionAsync(ct);
        await using var guard=new NpgsqlCommand("""
            SET TRANSACTION READ ONLY;
            SELECT current_user=@role AND session_user=@role AND NOT rolsuper AND NOT rolbypassrls
              AND NOT rolcreaterole AND NOT rolcreatedb AND NOT rolreplication
              AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=r.oid)
              FROM pg_roles r WHERE rolname=current_user
            """,db,tx);
        guard.Parameters.AddWithValue("role",role);
        if(await guard.ExecuteScalarAsync(ct) is not true)return "role";
        await using var check=new NpgsqlCommand(project==null?WriterSql:ReaderSql,db,tx);
        if(project!=null)check.Parameters.AddWithValue("project",project);
        return await check.ExecuteScalarAsync(ct) is true ? null :
            project == null ? "write_permissions" : "installation_or_migrations";
    }

    static async Task<bool> Probe(Func<Task<bool>> action,CancellationToken ct)
    {
        try{return await action();}
        catch(Exception) when(!ct.IsCancellationRequested){return false;}
    }

    public sealed record Report(bool Reader,bool Writer,string Storage)
    {
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public string? ReaderError { get; init; }
        [JsonIgnore(Condition = JsonIgnoreCondition.WhenWritingNull)]
        public string? WriterError { get; init; }
        public bool Ready=>Reader&&Writer&&Storage!="failed";
    }

    public static async Task<Report> Inspect(IServiceProvider services,CancellationToken ct)
    {
        var reader=services.GetRequiredService<IOptions<CentralTaskOptions>>().Value;
        var writer=services.GetRequiredService<IOptions<CentralTaskWriterOptions>>().Value;
        var storage=services.GetRequiredService<IOptions<FileStorageOptions>>().Value;
        var read=CheckDb(reader.ConnectionString,"metis_reader",reader.ProjectRef,ct);
        var write=CheckDb(writer.ConnectionString,"metis_writer",null,ct);
        var bucket=storage.Provider=="Disabled"?"disabled":
            await Probe(()=>((FileContentStore)services.GetRequiredService<IFileContentStore>()).CheckBucket(ct),ct)?"ready":"failed";
        var errors = await Task.WhenAll(read, write);
        return new(errors[0] == null, errors[1] == null, bucket)
        {
            ReaderError = errors[0], WriterError = errors[1]
        };
    }
}
