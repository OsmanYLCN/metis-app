using Microsoft.AspNetCore.Http;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;
using PersonalOS.Api.Modules.Operations;
using PersonalOS.Api.Modules.Tasks;
using PersonalOS.Api.Modules.Files;

internal static class OperationsChecks
{
    public static async Task Run()
    {
        var temp=Directory.CreateTempSubdirectory("metis-ops-");
        using var services=new ServiceCollection().BuildServiceProvider();
        var monitor=new ServiceMonitor(temp.FullName,services,NullLogger.Instance);
        var marker=Path.Combine(temp.FullName,"maintenance");
        try
        {
            var ctx=new DefaultHttpContext();
            ctx.Request.Path="/api/v1/files/private-id/chunks/0";
            ctx.Request.Headers.Authorization="Bearer test-only";
            ctx.Request.Method="POST";
            ctx.Request.ContentLength=37;
            await monitor.Observe(ctx,_=>Task.CompletedTask);
            await monitor.Observe(ctx,c=>{c.Response.StatusCode=500;return Task.CompletedTask;});
            File.WriteAllText(marker,"");
            await monitor.Observe(ctx,_=>throw new InvalidOperationException("Maintenance bypassed"));
            if(ctx.Response.StatusCode!=503||ctx.Response.Headers.RetryAfter!="60")throw new Exception("Retry");
            ctx.Request.Path="/health";
            await monitor.Observe(ctx,c=>{c.Response.StatusCode=200;return Task.CompletedTask;});
            var report=new ServiceReadiness.Report(true,true,"disabled");
            var text=monitor.Render(report);
            foreach(var line in new[]{"requests_total 2","failures_total 1","file_writes_total 1","file_upload_bytes_total 37","maintenance 1","active 0","storage_enabled 0"})
                if(!text.Contains("metis_"+line+"\n"))throw new Exception(line);
            if(!report.Ready||new ServiceReadiness.Report(true,true,"failed").Ready||ctx.Response.StatusCode!=200||
                text.Contains("private-id")||text.Contains("test-only"))throw new Exception("Unsafe report");
            Console.WriteLine("Maintenance, retry, health, counters and redaction passed.");
        }
        finally{monitor.Dispose();File.Delete(marker);temp.Delete();}
        if(int.TryParse(Environment.GetEnvironmentVariable("METIS_OPS_TEST_PORT"),out var port))
        {
            var config=new ServiceCollection();
            config.Configure<CentralTaskOptions>(o=>{
                o.Host="127.0.0.1";o.Port=port;o.Username="metis_reader";o.ProjectRef="test-project";o.AllowLocalDevelopment=true;
            });
            config.Configure<CentralTaskWriterOptions>(o=>{
                o.Host="127.0.0.1";o.Port=port;o.Username="metis_writer";o.ProjectRef="test-project";o.AllowLocalDevelopment=true;
            });
            config.Configure<FileStorageOptions>(o=>o.Provider="Disabled");
            using var provider=config.BuildServiceProvider();
            var result=await ServiceReadiness.Inspect(provider,CancellationToken.None);
            if(!result.Ready)throw new Exception(result.ToString());
            Console.WriteLine("PostgreSQL restricted roles and migrations through 0024 passed.");
        }
    }
}
