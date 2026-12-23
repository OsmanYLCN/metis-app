using System.Diagnostics;
using System.Globalization;
using System.Text;

namespace PersonalOS.Api.Modules.Operations;

// A local textfile collector. No log labels from request data or user accounts.
public sealed class ServiceMonitor(string directory, IServiceProvider services, ILogger log) : BackgroundService
{
    long requests, failed, rejected, slow, active, uploaded, downloaded, reads, writes;
    readonly long started=DateTimeOffset.UtcNow.ToUnixTimeSeconds();
    public bool Maintenance=>File.Exists(Path.Combine(directory,"maintenance"));

    public async Task Observe(HttpContext context,RequestDelegate next)
    {
        if(!context.Request.Path.StartsWithSegments("/api")){await next(context);return;}
        if(Maintenance)
        {
            context.Response.StatusCode=StatusCodes.Status503ServiceUnavailable;
            context.Response.Headers.RetryAfter="60";
            return;
        }
        var start=Stopwatch.GetTimestamp();
        Interlocked.Increment(ref active);
        try { await next(context); }
        finally
        {
            Interlocked.Decrement(ref active);
            Interlocked.Increment(ref requests);
            if(Stopwatch.GetElapsedTime(start)>=TimeSpan.FromSeconds(2))Interlocked.Increment(ref slow);
            var status=context.Response.StatusCode;
            if(status>=500)Interlocked.Increment(ref failed);
            if(status==429)Interlocked.Increment(ref rejected);
            if(status is >=200 and <300 && context.Request.Path.StartsWithSegments("/api/v1/files")
                && context.Request.Path.Value!.Contains("/chunks/",StringComparison.OrdinalIgnoreCase))
            {
                if(HttpMethods.IsPost(context.Request.Method))
                {
                    Interlocked.Increment(ref writes);
                    Interlocked.Add(ref uploaded,context.Request.ContentLength??0);
                }
                else if(HttpMethods.IsGet(context.Request.Method))
                {
                    Interlocked.Increment(ref reads);
                    Interlocked.Add(ref downloaded,context.Response.ContentLength??0);
                }
            }
        }
    }

    public string Render(ServiceReadiness.Report report)
    {
        var result=new StringBuilder();
        void Add(string key,long count)=>result.Append("metis_").Append(key).Append(' ')
            .Append(count.ToString(CultureInfo.InvariantCulture)).Append('\n');
        Add("start_seconds",started);
        Add("last_probe_seconds",DateTimeOffset.UtcNow.ToUnixTimeSeconds());
        Add("maintenance",Maintenance?1:0);
        Add("reader_up",report.Reader?1:0);
        Add("writer_up",report.Writer?1:0);
        Add("storage_enabled",report.Storage=="disabled"?0:1);
        Add("storage_up",report.Storage=="ready"?1:0);
        Add("active",Interlocked.Read(ref active));
        Add("requests_total",Interlocked.Read(ref requests));
        Add("failures_total",Interlocked.Read(ref failed));
        Add("rate_limited_total",Interlocked.Read(ref rejected));
        Add("slow_total",Interlocked.Read(ref slow));
        Add("file_upload_bytes_total",Interlocked.Read(ref uploaded));
        Add("file_download_bytes_total",Interlocked.Read(ref downloaded));
        Add("file_reads_total",Interlocked.Read(ref reads));
        Add("file_writes_total",Interlocked.Read(ref writes));
        return result.ToString();
    }

    protected override async Task ExecuteAsync(CancellationToken stoppingToken)
    {
        var path=Path.Combine(directory,"metis.prom");
        using var timer=new PeriodicTimer(TimeSpan.FromMinutes(5));
        do
        {
            try
            {
                var report=await ServiceReadiness.Inspect(services,stoppingToken);
                if(!report.Ready)log.LogWarning("Dependency check failed. Reader {Reader} Writer {Writer} Storage {Storage}",
                    report.Reader,report.Writer,report.Storage);
                await File.WriteAllTextAsync(path+".tmp",Render(report),stoppingToken);
                File.Move(path+".tmp",path,true);
            }
            catch(OperationCanceledException) when(stoppingToken.IsCancellationRequested){return;}
            catch(Exception){log.LogWarning("Service monitor failed");}
        }while(await timer.WaitForNextTickAsync(stoppingToken));
    }
}
