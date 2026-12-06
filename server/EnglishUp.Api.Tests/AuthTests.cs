using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using EnglishUp.Api.Data;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.Hosting;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace EnglishUp.Api.Tests;

public class ApiFactory : WebApplicationFactory<Program>
{
    private readonly string database = Guid.NewGuid().ToString();

    /// <summary>The app's clock; tests move it forward to pass time limits.</summary>
    public ManualClock Clock { get; } = new(DateTimeOffset.UtcNow);

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        // Every test learner registers from the same address; the limit has its own test.
        builder.UseSetting("RateLimits:RegistrationsPerHour", "1000");
        // Tests never start the Python voice; speech tests put in a fake one.
        builder.UseSetting("Tts:VieNeu:Enabled", "false");
        builder.ConfigureServices(services =>
        {
            // EF Core 9 keeps provider setup in IDbContextOptionsConfiguration; drop it with the options.
            services.RemoveAll<DbContextOptions<AppDbContext>>();
            services.RemoveAll<IDbContextOptionsConfiguration<AppDbContext>>();
            services.AddDbContext<AppDbContext>(options => options.UseInMemoryDatabase(database));
            services.RemoveAll<TimeProvider>();
            services.AddSingleton<TimeProvider>(Clock);
            // Never call Gemini from tests.
            services.RemoveAll<IEmbedder>();
            services.AddSingleton<IEmbedder>(new FakeEmbedder());
            services.RemoveAll<IAnswerer>();
            services.AddSingleton<IAnswerer>(new FakeAnswerer());
            services.RemoveAll<IWritingGrader>();
            services.AddSingleton<IWritingGrader>(new FakeWritingGrader());
            services.RemoveAll<IVstepGrader>();
            services.AddSingleton<IVstepGrader>(new FakeVstepGrader());
            services.RemoveAll<IWordFiller>();
            services.AddSingleton<IWordFiller>(new FakeWordFiller());
            services.RemoveAll<IExaminer>();
            services.AddSingleton<IExaminer>(new FakeExaminer());
        });
    }

    /// <summary>Every test app starts with the seed lessons in its database, as a fresh deployment does.</summary>
    protected override IHost CreateHost(IHostBuilder builder)
    {
        var host = base.CreateHost(builder);
        using var scope = host.Services.CreateScope();
        Content.SeedAsync(scope.ServiceProvider.GetRequiredService<AppDbContext>(), Content.SeedFolder, Clock.Now)
            .GetAwaiter().GetResult();
        return host;
    }

    private record Tokens(string AccessToken);

    /// <summary>A client for a freshly registered learner.</summary>
    public async Task<HttpClient> SignedInClient()
    {
        var client = CreateClient();
        var credentials = new { email = $"learner-{Guid.NewGuid():N}@example.test", password = "Learn#2026" };
        (await client.PostAsJsonAsync("/api/register", credentials)).EnsureSuccessStatusCode();
        var tokens = await (await client.PostAsJsonAsync("/api/login", credentials)).Content.ReadFromJsonAsync<Tokens>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens!.AccessToken);
        return client;
    }
}

public class ManualClock(DateTimeOffset now) : TimeProvider
{
    public DateTimeOffset Now { get; set; } = now;
    public override DateTimeOffset GetUtcNow() => Now;
}

public class AuthTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private const string Password = "Learn#2026";
    private readonly HttpClient client = factory.CreateClient();

    private record Tokens(string AccessToken, string RefreshToken, int ExpiresIn);

    private static string NewEmail() => $"learner-{Guid.NewGuid():N}@example.test";

    private Task<HttpResponseMessage> Register(string email, string password = Password) =>
        client.PostAsJsonAsync("/api/register", new { email, password });

    private Task<HttpResponseMessage> Login(string email, string password = Password) =>
        client.PostAsJsonAsync("/api/login", new { email, password });

    [Fact]
    public async Task Health_IsPublic()
    {
        var response = await client.GetAsync("/api/health");
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
    }

    [Fact]
    public async Task RegisteredLearner_CanLogInAndReadAccount()
    {
        var email = NewEmail();
        Assert.Equal(HttpStatusCode.OK, (await Register(email)).StatusCode);

        var login = await Login(email);
        Assert.Equal(HttpStatusCode.OK, login.StatusCode);
        var tokens = await login.Content.ReadFromJsonAsync<Tokens>();
        Assert.False(string.IsNullOrEmpty(tokens?.AccessToken));
        Assert.False(string.IsNullOrEmpty(tokens?.RefreshToken));

        using var request = new HttpRequestMessage(HttpMethod.Get, "/api/manage/info");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", tokens!.AccessToken);
        var info = await client.SendAsync(request);
        Assert.Equal(HttpStatusCode.OK, info.StatusCode);
        Assert.Contains(email, await info.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task RefreshToken_IssuesNewAccessToken()
    {
        var email = NewEmail();
        await Register(email);
        var tokens = await (await Login(email)).Content.ReadFromJsonAsync<Tokens>();

        var refresh = await client.PostAsJsonAsync("/api/refresh", new { refreshToken = tokens!.RefreshToken });
        Assert.Equal(HttpStatusCode.OK, refresh.StatusCode);
        Assert.False(string.IsNullOrEmpty((await refresh.Content.ReadFromJsonAsync<Tokens>())?.AccessToken));
    }

    [Fact]
    public async Task AccountInfo_RequiresToken()
    {
        var response = await client.GetAsync("/api/manage/info");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task WrongPassword_IsRejected()
    {
        var email = NewEmail();
        await Register(email);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Login(email, "Wrong#2026")).StatusCode);
    }

    [Fact]
    public async Task Registration_IsRateLimited_ButSigningInIsNot()
    {
        using var limited = factory.WithWebHostBuilder(b => b.UseSetting("RateLimits:RegistrationsPerHour", "2"));
        var visitor = limited.CreateClient();
        var email = NewEmail();
        Task<HttpResponseMessage> Post(string path, string address) =>
            visitor.PostAsJsonAsync(path, new { email = address, password = Password });

        Assert.Equal(HttpStatusCode.OK, (await Post("/api/register", email)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Post("/api/register", NewEmail())).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Post("/api/register", NewEmail())).StatusCode);
        for (var i = 0; i < 3; i++) Assert.Equal(HttpStatusCode.OK, (await Post("/api/login", email)).StatusCode);
    }

    [Fact]
    public async Task DuplicateEmail_IsRejected()
    {
        var email = NewEmail();
        await Register(email);
        Assert.Equal(HttpStatusCode.BadRequest, (await Register(email)).StatusCode);
    }

    [Fact]
    public async Task ChangePassword_NeedsTheCurrentOne_ThenTheNewOneSignsIn()
    {
        var email = NewEmail();
        await Register(email);
        var tokens = await (await Login(email)).Content.ReadFromJsonAsync<Tokens>();
        Task<HttpResponseMessage> Change(string oldPassword, string newPassword)
        {
            var request = new HttpRequestMessage(HttpMethod.Post, "/api/manage/info")
            {
                Content = JsonContent.Create(new { oldPassword, newPassword }),
            };
            request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", tokens!.AccessToken);
            return client.SendAsync(request);
        }

        var wrong = await Change("Wrong#2026", "Fresh#2027");
        Assert.Equal(HttpStatusCode.BadRequest, wrong.StatusCode);
        Assert.Contains("PasswordMismatch", await wrong.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.BadRequest, (await Change(Password, "weak")).StatusCode);

        Assert.Equal(HttpStatusCode.OK, (await Change(Password, "Fresh#2027")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Login(email)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Login(email, "Fresh#2027")).StatusCode);
    }

    [Theory]
    [InlineData("Ab#1")]
    [InlineData("alllowercase#1")]
    [InlineData("NoDigits#Here")]
    public async Task WeakPassword_IsRejected(string password)
    {
        Assert.Equal(HttpStatusCode.BadRequest, (await Register(NewEmail(), password)).StatusCode);
    }
}
