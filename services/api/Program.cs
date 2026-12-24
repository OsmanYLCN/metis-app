using Microsoft.AspNetCore.Authentication;
using PersonalOS.Api.Modules.Assistant;
using PersonalOS.Api.Modules.Files;
using PersonalOS.Api.Modules.Workspace;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using PersonalOS.Api.Modules.Identity;
using PersonalOS.Api.Modules.Tasks;
using PersonalOS.Api.Modules.Operations;

var heroku = args is ["--heroku"] or ["--heroku", "--check-service"];
var desktop = Environment.GetEnvironmentVariable("METIS_DESKTOP_API") == "1";
var central = heroku || Environment.GetEnvironmentVariable("METIS_CENTRAL_API") == "1";
var probe = args is ["--check-service"] or ["--heroku", "--check-service"];
if(probe&&!central)throw new InvalidOperationException("Central mode required.");
var builder = WebApplication.CreateBuilder(probe || heroku ? Array.Empty<string>() : args);
if (heroku) HerokuHosting.Configure(builder.Configuration);
var opsDirectory=central?Environment.GetEnvironmentVariable("METIS_OPS_DIR"):null;
if(!string.IsNullOrEmpty(opsDirectory))
{
    if(!Path.IsPathFullyQualified(opsDirectory)||!Directory.Exists(opsDirectory))
        throw new InvalidOperationException("METIS_OPS_DIR must point to an existing absolute directory.");
    builder.Services.AddSingleton(s=>new ServiceMonitor(opsDirectory,s,
        s.GetRequiredService<ILoggerFactory>().CreateLogger("Metis.Service")));
    builder.Services.AddHostedService(s=>s.GetRequiredService<ServiceMonitor>());
}
if (central)
{
    var config = builder.Configuration;
    var host = config["AllowedHosts"];
    if (desktop || !builder.Environment.IsProduction()
        || string.IsNullOrWhiteSpace(host) || !host.Contains('.') || Uri.CheckHostName(host) != UriHostNameType.Dns
        || config["Identity:Provider"] != "Supabase"
        || config["CentralTasks:Provider"] != "PostgreSql"
        || config["CentralTaskWriter:Provider"] != "PostgreSql"
        || config.GetValue<bool>("CentralTasks:AllowLocalDevelopment")
        || config.GetValue<bool>("CentralTaskWriter:AllowLocalDevelopment")
        || config["FileStorage:Provider"] is not ("Disabled" or "R2")
        || config.GetSection("Kestrel:Endpoints").Exists())
        throw new InvalidOperationException("Invalid central API settings. See docs/central-api.md.");
    // Only the explicit Heroku web command can listen outside loopback.
    if (!probe) builder.WebHost.UseUrls(heroku ? HerokuHosting.WebUrl() : "http://127.0.0.1:5080");
    builder.WebHost.ConfigureKestrel(options => options.AddServerHeader = false);
}
if (desktop)
{
    // The desktop child runs independently of the working directory and launchSettings.
    // Read credentials from the same per-user store as dev:api, never from the bundle.
    builder.Configuration.Sources.Clear();
    builder.Configuration.AddUserSecrets<Program>(optional: true, reloadOnChange: false)
        .AddEnvironmentVariables();
    builder.Configuration["AllowedHosts"] = "127.0.0.1;localhost";
    builder.WebHost.UseUrls("http://127.0.0.1:5080");
}

if (central || desktop)
{
    // No framework request logs, auth exceptions, SQL, request targets or provider bodies.
    builder.Logging.ClearProviders();
    builder.Logging.AddSimpleConsole(options => { options.IncludeScopes = false; options.SingleLine = true; });
    builder.Logging.AddFilter((_, category, level) =>
        category == "Metis.Service" && level >= LogLevel.Warning);
}
builder.Services.AddProblemDetails();
builder.Services.AddIdentityFoundation(builder.Configuration);
builder.Services.AddTasksFoundation(builder.Configuration);
builder.Services.AddWorkspace();
builder.Services.AddFiles(builder.Configuration);
builder.Services.AddAssistant(builder.Configuration);
builder.Services.AddHealthChecks()
    .AddCheck("process", () => HealthCheckResult.Healthy());

// The packaged desktop only needs the Windows webview origin.
string[] origins = (central || desktop) && !builder.Environment.IsDevelopment()
    ? ["http://tauri.localhost"]
    : ["http://127.0.0.1:1420", "http://localhost:1420", "http://127.0.0.1:4173", "http://tauri.localhost"];
builder.Services.AddCors(options => options.AddPolicy("LocalDesktop", policy =>
    policy.WithOrigins(origins)
        .WithMethods("GET", "POST", "PATCH")
        .WithHeaders("Content-Type", "Authorization")));

var app = builder.Build();
if(probe)
{
    var report=await ServiceReadiness.Inspect(app.Services,CancellationToken.None);
    Console.WriteLine(System.Text.Json.JsonSerializer.Serialize(report));
    Environment.ExitCode=report.Ready?0:1;
    await app.DisposeAsync();
    return;
}
if (central || desktop)
{
    var safeLog = app.Services.GetRequiredService<ILoggerFactory>().CreateLogger("Metis.Service");
    app.Use(async (context, next) =>
    {
        context.Response.OnStarting(() =>
        {
            context.Response.Headers.CacheControl = "no-store";
            context.Response.Headers["X-Content-Type-Options"] = "nosniff";
            context.Response.Headers["Referrer-Policy"] = "no-referrer";
            if (context.Response.StatusCode >= 500)
                safeLog.LogWarning("Service failure {Status}", context.Response.StatusCode);
            return Task.CompletedTask;
        });
        // Reject cleartext or ambiguous router requests before handling auth or CORS.
        if (heroku && context.Request.Headers["X-Forwarded-Proto"].ToString() != "https")
        {
            context.Response.StatusCode = StatusCodes.Status400BadRequest;
            return;
        }
        await next(context);
    });
}
if(app.Services.GetService<ServiceMonitor>() is {} monitor)app.Use(monitor.Observe);
app.UseExceptionHandler();
if (central || desktop || app.Environment.IsDevelopment()) app.UseCors("LocalDesktop");
if (central)
{
    EmailConfirmation.Map(app);
    // Protect new API routes by default. Existing filters still perform authorization.
    app.Use(async (context, next) =>
    {
        var path = context.Request.Path;
        if (path.StartsWithSegments("/api") && path != "/api/v1/auth/status" && path != "/api/v1/auth/session")
        {
            var auth = await context.AuthenticateAsync(SupabaseBearerOptions.Scheme);
            if (!auth.Succeeded)
            {
                context.Response.Headers.WWWAuthenticate = "Bearer";
                context.Response.StatusCode = StatusCodes.Status401Unauthorized;
                return;
            }
        }
        await next(context);
    });
}
app.MapIdentityFoundation();
app.MapTasksFoundation();
app.MapChangeFeed();
app.MapWorkspace();
app.MapFiles();
app.MapAssistant();

app.MapHealthChecks("/health", new HealthCheckOptions
{
    ResponseWriter = async (context, report) =>
    {
        await context.Response.WriteAsJsonAsync(new
        {
            status = report.Status.ToString(),
            service = "personal-os-api",
            scope = "process-only"
        }, context.RequestAborted);
    }
}).WithMetadata(new HttpMethodMetadata(["GET"]));

if (desktop)
{
    // Only Metis owns the writing end of this pipe. EOF also covers abrupt exits.
    _ = Task.Run(async () =>
    {
        using var parent = Console.OpenStandardInput();
        var buffer = new byte[1];
        try { while (await parent.ReadAsync(buffer) != 0) { } }
        catch (IOException) { /* The parent closed its pipe. */ }
        app.Lifetime.StopApplication();
    });
}
app.Run();
