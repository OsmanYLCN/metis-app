using PersonalOS.Api.Modules.Assistant;
using PersonalOS.Api.Modules.Files;
using PersonalOS.Api.Modules.Workspace;
using Microsoft.AspNetCore.Diagnostics.HealthChecks;
using Microsoft.Extensions.Diagnostics.HealthChecks;
using PersonalOS.Api.Modules.Identity;
using PersonalOS.Api.Modules.Tasks;

var desktop = Environment.GetEnvironmentVariable("METIS_DESKTOP_API") == "1";
var builder = WebApplication.CreateBuilder(args);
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

builder.Services.AddProblemDetails();
builder.Services.AddIdentityFoundation(builder.Configuration);
builder.Services.AddTasksFoundation(builder.Configuration);
builder.Services.AddWorkspace();
builder.Services.AddFiles(builder.Configuration);
builder.Services.AddAssistant(builder.Configuration);
builder.Services.AddHealthChecks()
    .AddCheck("process", () => HealthCheckResult.Healthy());

// The packaged desktop only needs the Windows webview origin.
string[] origins = desktop && !builder.Environment.IsDevelopment()
    ? ["http://tauri.localhost"]
    : ["http://127.0.0.1:1420", "http://localhost:1420", "http://127.0.0.1:4173", "http://tauri.localhost"];
builder.Services.AddCors(options => options.AddPolicy("LocalDesktop", policy =>
    policy.WithOrigins(origins)
        .WithMethods("GET", "POST", "PATCH")
        .WithHeaders("Content-Type", "Authorization")));

var app = builder.Build();
app.UseExceptionHandler();
if (desktop || app.Environment.IsDevelopment()) app.UseCors("LocalDesktop");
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
