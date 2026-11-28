using System.Security.Claims;
using System.Threading.RateLimiting;
using Microsoft.AspNetCore.RateLimiting;

namespace EnglishUp.Api;

/// <summary>Request limits on the endpoints that can be used to drain the shared Gemini quota.</summary>
public static class RateLimits
{
    public const string Register = "register";
    /// <summary>
    /// Registrations an hour from one address. Behind the Vite proxy or any reverse proxy every request has the
    /// proxy's address, so this is then one limit for the whole server.
    /// </summary>
    public const int RegistrationsPerHour = 20;
    public const int GradingRequestsPerMinute = 10;

    public static IServiceCollection AddAppRateLimits(this IServiceCollection services) =>
        services.AddRateLimiter(options =>
        {
            options.OnRejected = (context, _) =>
            {
                // The app reads 429 from grading as "used up for today", so too many requests there answer 503.
                var grading = context.HttpContext.Request.Path.StartsWithSegments("/api/writing");
                context.HttpContext.Response.StatusCode =
                    grading ? StatusCodes.Status503ServiceUnavailable : StatusCodes.Status429TooManyRequests;
                return ValueTask.CompletedTask;
            };
            options.AddPolicy(Register, http => Window(
                http.Connection.RemoteIpAddress?.ToString() ?? "unknown",
                Setting(http, "RateLimits:RegistrationsPerHour", RegistrationsPerHour), TimeSpan.FromHours(1)));
            options.AddPolicy(Writing.RateLimit, http => Window(
                http.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "anonymous",
                Setting(http, "RateLimits:GradingRequestsPerMinute", GradingRequestsPerMinute), TimeSpan.FromMinutes(1)));
            options.AddPolicy(Speech.RateLimit, Speech.Partition);
        });

    /// <summary>Puts the registration limit on Identity's /register, which MapIdentityApi maps with its other routes.</summary>
    public static void LimitRegistration(this IEndpointConventionBuilder identity) => identity.Add(endpoint =>
    {
        if (endpoint is RouteEndpointBuilder route && route.RoutePattern.RawText?.EndsWith("/register") == true)
            endpoint.Metadata.Add(new EnableRateLimitingAttribute(Register));
    });

    private static int Setting(HttpContext http, string name, int fallback) =>
        http.RequestServices.GetRequiredService<IConfiguration>().GetValue(name, fallback);

    private static RateLimitPartition<string> Window(string key, int permits, TimeSpan window) =>
        RateLimitPartition.GetFixedWindowLimiter(key, _ => new FixedWindowRateLimiterOptions
        {
            PermitLimit = permits,
            Window = window,
            QueueLimit = 0,
        });
}
