using System.Net;
using System.Net.Http.Headers;
using System.Security.Claims;
using System.Text.Encodings.Web;
using System.Text.Json;
using Microsoft.AspNetCore.Authentication;
using Microsoft.AspNetCore.Builder;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.TestHost;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Hosting;
using Microsoft.Extensions.Logging;
using Microsoft.Extensions.Options;
using PersonalOS.Api.Modules.Files;
using PersonalOS.Api.Modules.Identity;
using PersonalOS.Api.Modules.Workspace;

internal static class FileContractChecks
{
    public static async Task Run()
    {
        var root = Path.Combine(Path.GetTempPath(), "metis-file-check-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(root);
        try
        {
            var builder = WebApplication.CreateBuilder(new WebApplicationOptions { EnvironmentName = "Development", ContentRootPath = root });
            builder.WebHost.UseTestServer();
            builder.Logging.ClearProviders();
            builder.Services.AddAuthentication().AddScheme<AuthenticationSchemeOptions, TestAuth>(SupabaseBearerOptions.Scheme, _ => { });
            builder.Services.AddSingleton<IFileManifestReader, Manifest>();
            builder.Services.Configure<FileStorageOptions>(o => o.Provider = "LocalDemo");
            builder.Services.AddSingleton<IFileContentStore, FileContentStore>();
            await using var app = builder.Build();
            app.MapFiles();
            await app.StartAsync();
            using var client = app.GetTestClient();
            var path = "/api/v1/files/" + Manifest.Id.ToString("N") + "/chunks/0";
            Check((await client.GetAsync(path)).StatusCode == HttpStatusCode.Unauthorized, "Anonymous read");
            client.DefaultRequestHeaders.Authorization = new("Bearer", "22222222-2222-4222-8222-222222222222");
            Check((await client.GetAsync(path)).StatusCode == HttpStatusCode.NotFound, "Other account read");
            Check((await Post(client, path, "hello"u8.ToArray())).StatusCode == HttpStatusCode.NotFound, "Other account write");
            client.DefaultRequestHeaders.Authorization = new("Bearer", Manifest.Owner.ToString());
            Check((await client.GetAsync(path)).StatusCode == HttpStatusCode.NotFound, "Missing chunk");
            Check((await Post(client, path, "wrong"u8.ToArray())).StatusCode == HttpStatusCode.BadRequest, "Checksum guard");
            Check((await Post(client, path, "toolong"u8.ToArray())).StatusCode == HttpStatusCode.BadRequest, "Length guard");
            Check((await Post(client, path, "hello"u8.ToArray())).IsSuccessStatusCode, "Upload");
            Check((await Post(client, path, "hello"u8.ToArray())).IsSuccessStatusCode, "Safe retry");
            using var download = await client.GetAsync(path);
            Check((await download.Content.ReadAsByteArrayAsync()).SequenceEqual("hello"u8.ToArray()), "Exact round trip");
            Check(download.Headers.CacheControl?.NoStore == true && download.Headers.GetValues("X-Content-Type-Options").Single() == "nosniff", "Response headers");
            Check((await client.GetAsync(path + "?other=user")).StatusCode == HttpStatusCode.BadRequest, "Query guard");
            Check((await client.GetAsync(path[..^1] + "1")).StatusCode == HttpStatusCode.BadRequest, "Part bounds");
            // Corrupt the private demo object, then confirm the API never returns bad bytes.
            var objectPath = Directory.GetFiles(Path.Combine(root, "work"), "*", SearchOption.AllDirectories).Single();
            await File.WriteAllBytesAsync(objectPath, "wrong"u8.ToArray());
            Check((await client.GetAsync(path)).StatusCode == HttpStatusCode.BadGateway, "Stored corruption");
            var env = app.Services.GetRequiredService<IHostEnvironment>();
            using var disabled = new FileContentStore(Options.Create(new FileStorageOptions()), env);
            Check(!disabled.Ready, "Default disabled");
            env.EnvironmentName = "Production";
            using var productionDemo = new FileContentStore(Options.Create(new FileStorageOptions { Provider = "LocalDemo" }), env);
            Check(!productionDemo.Ready, "Demo unavailable in production");
            var payload = Manifest.Payload();
            Check(FilePayload.Valid("file", payload), "Manifest");
            var invalid = JsonSerializer.SerializeToElement(new { title = "../escape", parentId = (string?)null, lifecycle = "active" });
            Check(!FilePayload.Valid("folder", invalid), "Unsafe filename");
            await app.StopAsync();
            Console.WriteLine("PASS files API: authenticated owner access, bounded chunks, retry, exact bytes, stored corruption, private demo and production guard");
        }
        finally
        {
            // Only our generated temporary directory is removed.
            if (Path.GetDirectoryName(Path.GetFullPath(root)) == Path.GetFullPath(Path.GetTempPath()).TrimEnd(Path.DirectorySeparatorChar))
                Directory.Delete(root, true);
        }
    }
    static void Check(bool pass, string label) { if (!pass) throw new InvalidOperationException(label); }
    static Task<HttpResponseMessage> Post(HttpClient client, string path, byte[] bytes)
    {
        var content = new ByteArrayContent(bytes); content.Headers.ContentType = new MediaTypeHeaderValue("application/octet-stream");
        return client.PostAsync(path, content);
    }
    sealed class Manifest : IFileManifestReader
    {
        public static readonly Guid Owner = Guid.Parse("11111111-1111-4111-8111-111111111111"), Id = Guid.Parse("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa");
        public string Project => "test-project";
        public static JsonElement Payload() => JsonSerializer.SerializeToElement(new { title = "hello.txt", folderId = (string?)null, noteId = (string?)null, bytes = 5, sha256 = FileModule.Hex("hello"u8.ToArray()), chunks = new[] { FileModule.Hex("hello"u8.ToArray()) }, lifecycle = "active" });
        public Task<JsonElement?> Read(Guid user, Guid id, CancellationToken ct) => Task.FromResult<JsonElement?>(user == Owner && id == Id ? Payload() : null);
    }
    // Test-only authentication transport. Production uses the existing verified Supabase JWT handler.
    sealed class TestAuth(IOptionsMonitor<AuthenticationSchemeOptions> o, ILoggerFactory log, UrlEncoder encoder) : AuthenticationHandler<AuthenticationSchemeOptions>(o, log, encoder)
    {
        protected override Task<AuthenticateResult> HandleAuthenticateAsync()
        {
            var header = Request.Headers.Authorization.ToString();
            if (!header.StartsWith("Bearer ") || !Guid.TryParse(header[7..], out var id)) return Task.FromResult(AuthenticateResult.NoResult());
            var principal = new ClaimsPrincipal(new ClaimsIdentity(new[] { new Claim("sub", id.ToString()) }, Scheme.Name));
            return Task.FromResult(AuthenticateResult.Success(new AuthenticationTicket(principal, Scheme.Name)));
        }
    }
}
