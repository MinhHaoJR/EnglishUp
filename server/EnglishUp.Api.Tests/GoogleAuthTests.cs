using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using EnglishUp.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace EnglishUp.Api.Tests;

/// <summary>Accepts tokens of the form "ok|subject|email|verified"; anything else is invalid.</summary>
public class FakeGoogleValidator : IGoogleTokenValidator
{
    public Task<GoogleIdentity?> ValidateAsync(string credential, string clientId)
    {
        // "down" stands for Google's signing keys being unreachable.
        if (credential == "down") throw new HttpRequestException("Google keys unreachable");
        var parts = credential.Split('|');
        return Task.FromResult(parts is ["ok", _, _, _]
            ? new GoogleIdentity(parts[1], parts[2], parts[3] == "true")
            : null);
    }
}

public class GoogleFactory(string? clientId) : ApiFactory
{
    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        if (clientId is not null) builder.UseSetting("Authentication:Google:ClientId", clientId);
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<IGoogleTokenValidator>();
            services.AddSingleton<IGoogleTokenValidator>(new FakeGoogleValidator());
        });
    }
}

public class GoogleAuthTests : IDisposable
{
    private readonly GoogleFactory factory = new("test-client.apps.googleusercontent.com");
    private readonly HttpClient client;

    public GoogleAuthTests() => client = factory.CreateClient();

    public void Dispose() => factory.Dispose();

    private static string NewEmail() => $"google-{Guid.NewGuid():N}@example.test";

    private Task<HttpResponseMessage> Google(string credential) =>
        client.PostAsJsonAsync("/api/auth/google", new { credential });

    private static string Token(string subject, string email, bool verified = true) => $"ok|{subject}|{email}|{(verified ? "true" : "false")}";

    private async Task<int> UserCount(string email)
    {
        using var scope = factory.Services.CreateScope();
        return await scope.ServiceProvider.GetRequiredService<AppDbContext>().Users.CountAsync(u => u.Email == email);
    }

    [Fact]
    public async Task ProvidersExposeTheClientIdWhenConfigured()
    {
        var body = await (await client.GetAsync("/api/auth/providers")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("test-client.apps.googleusercontent.com", body.GetProperty("google").GetProperty("clientId").GetString());
    }

    [Fact]
    public async Task ProvidersAreNullAndSignInIs404WithoutAClientId()
    {
        using var plain = new GoogleFactory(null);
        var http = plain.CreateClient();
        var body = await (await http.GetAsync("/api/auth/providers")).Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal(JsonValueKind.Null, body.GetProperty("google").ValueKind);
        Assert.Equal(HttpStatusCode.NotFound,
            (await http.PostAsJsonAsync("/api/auth/google", new { credential = Token("s", NewEmail()) })).StatusCode);
    }

    [Fact]
    public async Task GoogleUnreachableIs503NotAWrongTokenError()
    {
        var response = await Google("down");
        Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
    }

    [Fact]
    public async Task InvalidTokenAndUnverifiedEmailAreRefused()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await Google("garbage")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Google("")).StatusCode);
        var email = NewEmail();
        Assert.Equal(HttpStatusCode.Unauthorized, (await Google(Token("sub-unverified", email, false))).StatusCode);
        Assert.Equal(0, await UserCount(email));
    }

    [Fact]
    public async Task NewGoogleUserIsCreatedAndGetsAUsableToken()
    {
        var email = NewEmail();
        var response = await Google(Token("sub-new", email));
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        // The app moves a guest's progress only into an account the sign-in has just created.
        Assert.Equal("true", Assert.Single(response.Headers.GetValues(GoogleAuth.CreatedHeader)));
        var body = await response.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Bearer", body.GetProperty("tokenType").GetString());
        Assert.False(string.IsNullOrEmpty(body.GetProperty("refreshToken").GetString()));
        Assert.True(body.GetProperty("expiresIn").GetInt32() > 0);

        using var authed = factory.CreateClient();
        authed.DefaultRequestHeaders.Authorization =
            new AuthenticationHeaderValue("Bearer", body.GetProperty("accessToken").GetString());
        var me = await authed.GetAsync("/api/me");
        Assert.Equal(HttpStatusCode.OK, me.StatusCode);
        Assert.Contains(email, await me.Content.ReadAsStringAsync());

        using var scope = factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();
        var user = await users.FindByLoginAsync("Google", "sub-new");
        Assert.Equal(email, user?.Email);
        Assert.True(user!.EmailConfirmed);
    }

    [Fact]
    public async Task SameSubjectSignsInToTheSameUser()
    {
        var email = NewEmail();
        Assert.Equal(HttpStatusCode.OK, (await Google(Token("sub-twice", email))).StatusCode);
        var again = await Google(Token("sub-twice", email));
        Assert.Equal(HttpStatusCode.OK, again.StatusCode);
        Assert.False(again.Headers.Contains(GoogleAuth.CreatedHeader));
        Assert.Equal(1, await UserCount(email));
    }

    [Fact]
    public async Task ExistingPasswordAccountGetsTheGoogleLoginLinked()
    {
        var email = NewEmail();
        (await client.PostAsJsonAsync("/api/register", new { email, password = "Learn#2026" })).EnsureSuccessStatusCode();
        var linked = await Google(Token("sub-link", email));
        Assert.Equal(HttpStatusCode.OK, linked.StatusCode);
        Assert.False(linked.Headers.Contains(GoogleAuth.CreatedHeader));
        Assert.Equal(1, await UserCount(email));
        using var scope = factory.Services.CreateScope();
        var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();
        Assert.Equal(email, (await users.FindByLoginAsync("Google", "sub-link"))?.Email);
        Assert.True(await users.HasPasswordAsync((await users.FindByEmailAsync(email))!));
    }

    [Fact]
    public async Task LockedAccountIsForbidden()
    {
        var email = NewEmail();
        Assert.Equal(HttpStatusCode.OK, (await Google(Token("sub-locked", email))).StatusCode);
        using (var scope = factory.Services.CreateScope())
        {
            var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();
            var user = (await users.FindByEmailAsync(email))!;
            await users.SetLockoutEnabledAsync(user, true);
            await users.SetLockoutEndDateAsync(user, DateTimeOffset.MaxValue);
        }
        var response = await Google(Token("sub-locked", email));
        Assert.Equal(HttpStatusCode.Forbidden, response.StatusCode);
        Assert.Equal("LockedOut", (await response.Content.ReadFromJsonAsync<JsonElement>()).GetProperty("detail").GetString());
    }
}
