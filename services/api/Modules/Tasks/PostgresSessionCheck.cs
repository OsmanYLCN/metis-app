using Npgsql;

namespace PersonalOS.Api.Modules.Tasks;

public sealed partial class PostgresTaskReader
{
    internal async Task<bool> SessionAllowed(Guid user, Guid session, string assurance, CancellationToken cancellation)
    {
        using var timeout = CancellationTokenSource.CreateLinkedTokenSource(cancellation);
        timeout.CancelAfter(TimeSpan.FromSeconds(5));
        try
        {
            await using var query = source.CreateCommand("select metis.session_allowed($1,$2,$3)");
            query.Parameters.AddWithValue(user);
            query.Parameters.AddWithValue(session);
            query.Parameters.AddWithValue(assurance);
            return await query.ExecuteScalarAsync(timeout.Token) is true;
        }
        catch (Exception ex) when (ex is NpgsqlException or TimeoutException or OperationCanceledException)
        {
            return false;
        }
    }
}
