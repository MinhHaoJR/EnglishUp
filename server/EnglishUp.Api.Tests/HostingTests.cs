using System.Net;
using System.Net.Http.Json;
using EnglishUp.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace EnglishUp.Api.Tests;

/// <summary>Running online behind Vercel and Render: caching, the learner's address and sign-in keys.</summary>
public class HostingTests
{
    private sealed class HostingFactory(params (string Key, string Value)[] settings) : ApiFactory
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            foreach (var (key, value) in settings) builder.UseSetting(key, value);
        }
    }

    [Fact]
    public async Task ApiAnswersAreNeverCachedButTheLessonLibraryStillRevalidates()
    {
        using var factory = new HostingFactory();
        var client = factory.CreateClient();

        var health = await client.GetAsync("/api/health");
        Assert.Equal("no-store", health.Headers.CacheControl?.ToString());

        var signedIn = await factory.SignedInClient();
        var points = await signedIn.GetAsync("/api/points");
        Assert.Equal(HttpStatusCode.OK, points.StatusCode);
        Assert.Equal("no-store", points.Headers.CacheControl?.ToString());

        var content = await client.GetAsync("/api/content");
        Assert.Equal("no-cache", content.Headers.CacheControl?.ToString());
        Assert.NotNull(content.Headers.ETag);
    }

    [Fact]
    public async Task BehindProxiesTheRegistrationLimitCountsEachLearnersOwnAddress()
    {
        using var factory = new HostingFactory(("ForwardedHeaders:Enabled", "true"),
            ("RateLimits:RegistrationsPerHour", "1"));
        var client = factory.CreateClient();

        // Vercel adds the learner's address, Render adds Vercel's: the API takes the learner's.
        Task<HttpResponseMessage> Register(string learner)
        {
            var request = new HttpRequestMessage(HttpMethod.Post, "/api/register")
            {
                Content = JsonContent.Create(new { email = $"proxy-{Guid.NewGuid():N}@example.test", password = "Learn#2026" }),
            };
            request.Headers.Add("X-Forwarded-For", $"{learner}, 76.76.21.21");
            return client.SendAsync(request);
        }

        Assert.Equal(HttpStatusCode.OK, (await Register("203.0.113.10")).StatusCode);
        // A second learner behind the same proxy is not blocked by the first one's registration.
        Assert.Equal(HttpStatusCode.OK, (await Register("203.0.113.20")).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Register("203.0.113.10")).StatusCode);
    }

    [Fact]
    public async Task OnlineTheSignInKeysAreKeptInTheDatabase()
    {
        using var online = new HostingFactory(("DataProtection:UseDatabase", "true"));
        await online.SignedInClient();
        using (var scope = online.Services.CreateScope())
            Assert.NotEmpty(scope.ServiceProvider.GetRequiredService<AppDbContext>().DataProtectionKeys);

        // A computer running the API keeps its usual key folder unless told otherwise.
        using var local = new HostingFactory(("DataProtection:UseDatabase", "false"));
        await local.SignedInClient();
        using (var scope = local.Services.CreateScope())
            Assert.Empty(scope.ServiceProvider.GetRequiredService<AppDbContext>().DataProtectionKeys);
    }
}
