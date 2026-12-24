using System.Security.Cryptography;

namespace PersonalOS.Api.Modules.Identity;

internal static class EmailConfirmation
{
    public static void Map(IEndpointRouteBuilder endpoints)
    {
        using var stream = typeof(EmailConfirmation).Assembly.GetManifestResourceStream("EmailConfirmation.html")
            ?? throw new InvalidOperationException("Missing email confirmation page.");
        using var reader = new StreamReader(stream);
        var template = reader.ReadToEnd();

        // Public return page only. Supabase verifies the email, Metis handles login.
        endpoints.MapGet("/auth/confirm", (HttpContext context) =>
        {
            var nonce = Convert.ToBase64String(RandomNumberGenerator.GetBytes(24));
            context.Response.Headers.ContentSecurityPolicy =
                $"default-src 'none'; script-src 'nonce-{nonce}'; style-src 'nonce-{nonce}'; " +
                "base-uri 'none'; frame-ancestors 'none'; form-action 'none'";
            context.Response.Headers["X-Robots-Tag"] = "noindex, nofollow";
            return Results.Content(template.Replace("__NONCE__", nonce), "text/html; charset=utf-8");
        });
    }
}
