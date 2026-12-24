using System.Globalization;

namespace PersonalOS.Api.Modules.Operations;

internal static class HerokuHosting
{
    private static string Required(string name) =>
        Environment.GetEnvironmentVariable(name) is { } value && !string.IsNullOrWhiteSpace(value)
            ? value
            : throw new InvalidOperationException($"Missing Heroku config var: {name}.");

    public static string WebUrl()
    {
        if (!int.TryParse(Required("PORT"), NumberStyles.None, CultureInfo.InvariantCulture, out var port)
            || port is < 1 or > 65535)
            throw new InvalidOperationException("Invalid Heroku PORT.");
        return $"http://0.0.0.0:{port}";
    }

    public static void Configure(IConfiguration config)
    {
        // Share the existing central API's validation, TLS and restricted database roles.
        var project = Required("METIS_SUPABASE_PROJECT");
        var pooler = Required("METIS_SUPABASE_POOLER");
        config["AllowedHosts"] = Required("METIS_API_HOST");
        config["Identity:Provider"] = "Supabase";
        config["Identity:Authority"] = $"https://{project}.supabase.co/auth/v1";
        ConfigureRole("CentralTasks", "metis_reader", "METIS_READER_PASSWORD");
        ConfigureRole("CentralTaskWriter", "metis_writer", "METIS_WRITER_PASSWORD");

        void ConfigureRole(string section, string role, string passwordKey)
        {
            config[$"{section}:Provider"] = "PostgreSql";
            config[$"{section}:ProjectRef"] = project;
            config[$"{section}:Host"] = pooler;
            config[$"{section}:Port"] = "5432";
            // The Supabase pooler CA is not in the dyno's default OS trust store.
            config[$"{section}:RootCertificate"] ??=
                Path.Combine(AppContext.BaseDirectory, "Certificates", "supabase-prod-ca-2021.crt");
            config[$"{section}:Username"] = $"{role}.{project}";
            config[$"{section}:Password"] = Required(passwordKey);
        }
    }
}
