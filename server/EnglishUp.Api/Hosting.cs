using EnglishUp.Api.Data;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.Net.Http.Headers;

namespace EnglishUp.Api;

/// <summary>
/// What the API needs to run online behind proxies (Vercel rewrite, then Render): sign-in keys that survive restarts,
/// the learner's real address for rate limits, and no caching of personal data on the way.
/// </summary>
public static class Hosting
{
    public static IServiceCollection AddHosting(this IServiceCollection services, IConfiguration config,
        IHostEnvironment env)
    {
        // Bearer tokens are signed with Data Protection keys. In a container the default key folder is lost on every
        // restart, which would sign every learner out, so production keeps the keys in the database. A computer that
        // runs the API keeps its usual key folder unless DataProtection:UseDatabase says otherwise.
        var keys = services.AddDataProtection().SetApplicationName("EnglishUp");
        if (config.GetValue("DataProtection:UseDatabase", env.IsProduction()))
            keys.PersistKeysToDbContext<AppDbContext>();

        // Behind Vercel and Render every request comes from a proxy. With ForwardedHeaders:Enabled the API reads the
        // learner's address from X-Forwarded-For: Vercel adds the learner, Render adds Vercel, so the default limit of 2
        // takes the learner. Anyone calling Render directly can still set that header, so the address only steers rate
        // limits, never security decisions.
        if (config.GetValue("ForwardedHeaders:Enabled", false))
            services.Configure<ForwardedHeadersOptions>(options =>
            {
                options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
                options.ForwardLimit = config.GetValue("ForwardedHeaders:ForwardLimit", 2);
                options.KnownNetworks.Clear();
                options.KnownProxies.Clear();
            });
        return services;
    }

    /// <summary>Runs before everything else in the pipeline.</summary>
    public static void UseHosting(this WebApplication app)
    {
        if (app.Configuration.GetValue("ForwardedHeaders:Enabled", false)) app.UseForwardedHeaders();

        // API answers carry tokens and learners' data: no proxy or browser may keep them, unless an endpoint chose its
        // own policy (the public lesson library revalidates with its ETag; voices are already no-store).
        app.Use(async (context, next) =>
        {
            if (context.Request.Path.StartsWithSegments("/api"))
                context.Response.OnStarting(() =>
                {
                    if (!context.Response.Headers.ContainsKey(HeaderNames.CacheControl))
                        context.Response.Headers.CacheControl = "no-store";
                    return Task.CompletedTask;
                });
            await next();
        });
    }
}
