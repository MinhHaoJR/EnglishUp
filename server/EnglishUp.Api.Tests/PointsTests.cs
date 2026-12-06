using System.Net;
using System.Net.Http.Json;
using EnglishUp.Api.Data;
using Microsoft.Extensions.DependencyInjection;

namespace EnglishUp.Api.Tests;

public class PointsTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly double Now = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();

    private static object Attempt(string id, double score, double timestamp) =>
        new { id, skill = "vocabulary", score, duration = 5, timestamp, label = "word" };

    private static async Task Sync(HttpClient client, IEnumerable<object> attempts) =>
        (await client.PostAsJsonAsync("/api/sync", new { attempts, records = Array.Empty<object>() }))
        .EnsureSuccessStatusCode();

    private static async Task<PointsDto> Points(HttpClient client) =>
        (await client.GetFromJsonAsync<PointsDto>("/api/points"))!;

    [Theory]
    [InlineData(0, 1)]
    [InlineData(24, 1)]
    [InlineData(25, 2)]
    [InlineData(80, 4)]
    [InlineData(100, 5)]
    public void AttemptPoints_RiseWithScore(double score, int points) =>
        Assert.Equal(points, EnglishUp.Api.Points.ForAttempt(score));

    [Fact]
    public async Task Points_RequireToken()
    {
        var response = await factory.CreateClient().GetAsync("/api/points");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
    }

    [Fact]
    public async Task NewAttempts_EarnPointsOnlyOnce()
    {
        var client = await factory.SignedInClient();
        object[] attempts = [Attempt("a1", 100, Now), Attempt("a2", 30, Now), Attempt("a3", 0, Now)];

        await Sync(client, attempts);
        await Sync(client, attempts);

        var points = await Points(client);
        Assert.Equal(5 + 2 + 1 + Community.Bonus("first-practice"), points.Today);
        Assert.Equal(points.Today, points.Total);
        Assert.Equal(300, points.DailyCap);
    }

    [Fact]
    public async Task DailyCap_StopsFurtherPoints()
    {
        var client = await factory.SignedInClient();
        await Sync(client, Enumerable.Range(0, 70).Select(i => Attempt($"a{i}", 100, Now + i)));

        // Practice stops at the cap; badge bonuses come on top of it.
        Assert.Equal(300 + Community.Bonus("first-practice") + Community.Bonus("perfect-10"), (await Points(client)).Today);
    }

    [Fact]
    public async Task AttemptsOlderThanAWeek_AreKeptWithoutPoints()
    {
        var client = await factory.SignedInClient();
        var eightDaysAgo = Now - TimeSpan.FromDays(8).TotalMilliseconds;
        await Sync(client, [Attempt("old", 100, eightDaysAgo)]);

        Assert.Equal(Community.Bonus("first-practice"), (await Points(client)).Total);
        var state = await (await client.PostAsJsonAsync("/api/sync", new { attempts = Array.Empty<object>(), records = Array.Empty<object>() }))
            .Content.ReadFromJsonAsync<SyncPayload>();
        Assert.Single(state!.Attempts);
    }

    [Fact]
    public async Task Points_CountTodayByTheAppsClock()
    {
        var realNow = factory.Clock.Now;
        var appNow = realNow.AddDays(3);
        factory.Clock.Now = appNow;
        try
        {
            // Signed in after the move: a token from before it would have expired.
            var client = await factory.SignedInClient();
            var me = await client.GetFromJsonAsync<Me>("/api/manage/info");
            using (var scope = factory.Services.CreateScope())
            {
                var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
                var userId = db.Users.Single(u => u.Email == me!.Email).Id;
                PointEntry Entry(string id, int points, DateTimeOffset at) => new()
                {
                    UserId = userId, Source = "attempt", SourceId = id, Points = points,
                    LocalDate = EnglishUp.Api.Points.Today(at), CreatedAt = at,
                };
                db.PointLedger.AddRange(Entry("app-day", 4, appNow), Entry("real-day", 2, realNow));
                await db.SaveChangesAsync();
            }

            var points = await Points(client);
            Assert.Equal((6, 4), (points.Total, points.Today));
        }
        finally
        {
            // The other tests in this class share the clock.
            factory.Clock.Now = realNow;
        }
    }

    private record Me(string Email);

    [Fact]
    public async Task SyncAndTheWeeklyBoard_UseTheAppsClock()
    {
        var realNow = factory.Clock.Now;
        // More than a week back, so the app's week and the real one never overlap.
        var appNow = realNow.AddDays(-8);
        factory.Clock.Now = appNow;
        try
        {
            // Signed in after the move, so the token belongs to the app's time.
            var client = await factory.SignedInClient();
            (await client.GetAsync("/api/profile")).EnsureSuccessStatusCode();
            await Sync(client, [Attempt("then", 100, appNow.ToUnixTimeMilliseconds())]);

            // Points and the badge land on the app's day, so they count as today and this week.
            var points = await Points(client);
            var earned = 5 + Community.Bonus("first-practice");
            Assert.Equal((earned, earned), (points.Total, points.Today));
            var board = await client.GetFromJsonAsync<LeaderboardDto>("/api/leaderboard?period=week");
            Assert.Equal(earned, board!.MyPoints);

            var me = await client.GetFromJsonAsync<Me>("/api/manage/info");
            using var scope = factory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var userId = db.Users.Single(u => u.Email == me!.Email).Id;
            Assert.Equal(appNow, db.LearnerProfiles.Single(p => p.UserId == userId).CreatedAt);
            Assert.All(db.PointLedger.Where(p => p.UserId == userId).ToList(),
                p => Assert.Equal(EnglishUp.Api.Points.Today(appNow), p.LocalDate));
        }
        finally
        {
            // The other tests in this class share the clock.
            factory.Clock.Now = realNow;
        }
    }

    [Fact]
    public async Task Points_BelongToTheirLearner()
    {
        var first = await factory.SignedInClient();
        await Sync(first, [Attempt("a1", 100, Now)]);

        Assert.Equal(0, (await Points(await factory.SignedInClient())).Total);
    }
}
