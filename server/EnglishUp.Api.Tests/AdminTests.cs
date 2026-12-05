using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using EnglishUp.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace EnglishUp.Api.Tests;

public class AdminTests
{
    private const string Password = "Learn#2026";
    private record Tokens(string AccessToken);

    /// <summary>A fresh database per test, so counts are exact.</summary>
    private static async Task<(ApiFactory factory, HttpClient admin)> Setup()
    {
        var factory = new ApiFactory();
        return (factory, await Learner(factory, admin: true));
    }

    internal static async Task<HttpClient> Learner(ApiFactory factory, bool admin = false, string? email = null)
    {
        var client = factory.CreateClient();
        email ??= $"learner-{Guid.NewGuid():N}@example.test";
        (await client.PostAsJsonAsync("/api/register", new { email, password = Password })).EnsureSuccessStatusCode();
        if (admin)
        {
            using var scope = factory.Services.CreateScope();
            Assert.True(await Admin.GrantAsync(
                scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>(),
                scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>(), email));
        }
        // Signing in after the grant puts the role in the token.
        var tokens = await (await client.PostAsJsonAsync("/api/login", new { email, password = Password }))
            .Content.ReadFromJsonAsync<Tokens>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", tokens!.AccessToken);
        return client;
    }

    [Fact]
    public async Task AdminArea_IsForAdminsOnly()
    {
        var (factory, admin) = await Setup();
        using var _ = factory;
        var learner = await Learner(factory);

        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateClient().GetAsync("/api/admin/overview")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await learner.GetAsync("/api/admin/overview")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await learner.GetAsync("/api/admin/users")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync("/api/admin/overview")).StatusCode);

        Assert.False((await learner.GetFromJsonAsync<MeDto>("/api/me"))!.IsAdmin);
        Assert.True((await admin.GetFromJsonAsync<MeDto>("/api/me"))!.IsAdmin);
    }

    [Fact]
    public async Task Heartbeats_SplitUsersIntoOnlineAndOffline()
    {
        var (factory, admin) = await Setup();
        using var _ = factory;
        var learner = await Learner(factory, email: "online@example.test");
        await Learner(factory, email: "never@example.test");

        Assert.Equal(HttpStatusCode.NoContent, (await learner.PostAsync("/api/presence", null)).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await learner.PostAsync("/api/presence", null)).StatusCode);
        var overview = await admin.GetFromJsonAsync<OverviewDto>("/api/admin/overview");
        Assert.Equal(3, overview!.Users);
        Assert.Equal(1, overview.Online);
        Assert.Equal(2, overview.Offline);

        var users = await admin.GetFromJsonAsync<List<AdminUserDto>>("/api/admin/users");
        Assert.Equal("online@example.test", users![0].Email); // most recently seen first
        Assert.True(users[0].Online);
        Assert.Null(users.Single(u => u.Email == "never@example.test").LastSeenAt);
        Assert.StartsWith("learner-", users.Single(u => u.IsAdmin).Email);

        // Three minutes without a heartbeat: offline, still listed with the time last seen.
        factory.Clock.Now += TimeSpan.FromMinutes(3);
        overview = await admin.GetFromJsonAsync<OverviewDto>("/api/admin/overview");
        Assert.Equal(0, overview!.Online);
        users = await admin.GetFromJsonAsync<List<AdminUserDto>>("/api/admin/users?search=ONLINE@");
        Assert.False(Assert.Single(users!).Online);
        Assert.NotNull(users![0].LastSeenAt);
    }

    [Fact]
    public async Task LockingAnAccount_StopsSignIn_AndAdminsCannotLockThemselves()
    {
        var (factory, admin) = await Setup();
        using var _ = factory;
        await Learner(factory, email: "locked@example.test");
        var users = await admin.GetFromJsonAsync<List<AdminUserDto>>("/api/admin/users");
        var target = users!.Single(u => u.Email == "locked@example.test");
        var self = users.Single(u => u.IsAdmin);

        Assert.Equal(HttpStatusCode.BadRequest,
            (await admin.PostAsJsonAsync($"/api/admin/users/{self.Id}/lock", new { locked = true })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,
            (await admin.PostAsJsonAsync("/api/admin/users/nobody/lock", new { locked = true })).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent,
            (await admin.PostAsJsonAsync($"/api/admin/users/{target.Id}/lock", new { locked = true })).StatusCode);
        var anonymous = factory.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.PostAsJsonAsync("/api/login",
            new { email = "locked@example.test", password = Password })).StatusCode);
        Assert.True((await admin.GetFromJsonAsync<List<AdminUserDto>>("/api/admin/users?search=locked"))![0].Locked);
        Assert.Equal(1, (await admin.GetFromJsonAsync<OverviewDto>("/api/admin/overview"))!.Locked);

        Assert.Equal(HttpStatusCode.NoContent,
            (await admin.PostAsJsonAsync($"/api/admin/users/{target.Id}/lock", new { locked = false })).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await anonymous.PostAsJsonAsync("/api/login",
            new { email = "locked@example.test", password = Password })).StatusCode);
    }

    [Fact]
    public async Task HidingALearner_TakesThemOffTheLeaderboard()
    {
        var (factory, admin) = await Setup();
        using var _ = factory;
        var learner = await Learner(factory, email: "rude@example.test");
        (await learner.PutAsJsonAsync("/api/profile", new { displayName = "Rude name", showOnLeaderboard = true }))
            .EnsureSuccessStatusCode();
        var id = (await admin.GetFromJsonAsync<List<AdminUserDto>>("/api/admin/users?search=rude name"))!.Single().Id;

        Assert.Equal(HttpStatusCode.NoContent, (await admin.PostAsync($"/api/admin/users/{id}/hide", null)).StatusCode);
        Assert.False((await learner.GetFromJsonAsync<ProfileDto>("/api/profile"))!.ShowOnLeaderboard);
    }

    [Fact]
    public async Task Revoke_TakesTheRoleAway()
    {
        var (factory, admin) = await Setup();
        using var _ = factory;
        var email = (await admin.GetFromJsonAsync<MeDto>("/api/me"))!.Email;
        using (var scope = factory.Services.CreateScope())
            Assert.True(await Admin.RevokeAsync(scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>(), email));
        Assert.False((await admin.GetFromJsonAsync<MeDto>("/api/me"))!.IsAdmin);
    }

    [Fact]
    public async Task Grant_FailsForUnknownEmail()
    {
        using var factory = new ApiFactory();
        using var scope = factory.Services.CreateScope();
        Assert.False(await Admin.GrantAsync(
            scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>(),
            scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>(), "nobody@example.test"));
    }

    [Fact]
    public async Task ApprovingAndRevokingAdmin_UpdatesRole_AndAdminsCannotDemoteThemselves()
    {
        var (factory, admin) = await Setup();
        using var _ = factory;
        var learner = await Learner(factory, email: "candidate@gmail.com");
        Assert.False((await learner.GetFromJsonAsync<MeDto>("/api/me"))!.IsAdmin);
        Assert.Equal(HttpStatusCode.Forbidden, (await learner.GetAsync("/api/admin/overview")).StatusCode);

        var users = await admin.GetFromJsonAsync<List<AdminUserDto>>("/api/admin/users");
        var target = users!.Single(u => u.Email == "candidate@gmail.com");
        var self = users.Single(u => u.IsAdmin);

        Assert.Equal(HttpStatusCode.BadRequest,
            (await admin.PostAsJsonAsync($"/api/admin/users/{self.Id}/admin", new { isAdmin = false })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,
            (await admin.PostAsJsonAsync("/api/admin/users/nobody/admin", new { isAdmin = true })).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent,
            (await admin.PostAsJsonAsync($"/api/admin/users/{target.Id}/admin", new { isAdmin = true })).StatusCode);
        Assert.True((await learner.GetFromJsonAsync<MeDto>("/api/me"))!.IsAdmin);
        Assert.True((await admin.GetFromJsonAsync<List<AdminUserDto>>("/api/admin/users?search=candidate"))![0].IsAdmin);
        Assert.Equal(2, (await admin.GetFromJsonAsync<OverviewDto>("/api/admin/overview"))!.Admins);

        Assert.Equal(HttpStatusCode.NoContent,
            (await admin.PostAsJsonAsync($"/api/admin/users/{target.Id}/admin", new { isAdmin = false })).StatusCode);
        Assert.False((await learner.GetFromJsonAsync<MeDto>("/api/me"))!.IsAdmin);
        Assert.Equal(1, (await admin.GetFromJsonAsync<OverviewDto>("/api/admin/overview"))!.Admins);
    }

    [Fact]
    public async Task DeletingAnAccount_RemovesUserAndOwnedData_AndAdminsCannotDeleteThemselves()
    {
        var (factory, admin) = await Setup();
        using var _ = factory;
        var learner = await Learner(factory, email: "remove-me@example.test");
        Assert.Equal(HttpStatusCode.NoContent, (await learner.PostAsync("/api/presence", null)).StatusCode);
        (await learner.PutAsJsonAsync("/api/profile", new { displayName = "To Remove", showOnLeaderboard = true }))
            .EnsureSuccessStatusCode();

        var users = await admin.GetFromJsonAsync<List<AdminUserDto>>("/api/admin/users");
        var target = users!.Single(u => u.Email == "remove-me@example.test");
        var self = users.Single(u => u.IsAdmin);

        Assert.Equal(HttpStatusCode.Forbidden, (await learner.DeleteAsync($"/api/admin/users/{target.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.DeleteAsync($"/api/admin/users/{self.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await admin.DeleteAsync("/api/admin/users/nobody")).StatusCode);

        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/admin/users/{target.Id}")).StatusCode);
        var remaining = await admin.GetFromJsonAsync<List<AdminUserDto>>("/api/admin/users");
        Assert.DoesNotContain(remaining!, u => u.Id == target.Id);
        Assert.Equal(1, (await admin.GetFromJsonAsync<OverviewDto>("/api/admin/overview"))!.Users);

        var anonymous = factory.CreateClient();
        Assert.Equal(HttpStatusCode.Unauthorized, (await anonymous.PostAsJsonAsync("/api/login",
            new { email = "remove-me@example.test", password = Password })).StatusCode);

        // Proxy-safe POST /delete endpoint also deletes cleanly.
        var second = await Learner(factory, email: "remove-post@example.test");
        Assert.Equal(HttpStatusCode.NoContent, (await second.PostAsync("/api/presence", null)).StatusCode);
        var secondTarget = (await admin.GetFromJsonAsync<List<AdminUserDto>>("/api/admin/users"))!
            .Single(u => u.Email == "remove-post@example.test");
        Assert.Equal(HttpStatusCode.NoContent,
            (await admin.PostAsync($"/api/admin/users/{secondTarget.Id}/delete", null)).StatusCode);
        Assert.DoesNotContain((await admin.GetFromJsonAsync<List<AdminUserDto>>("/api/admin/users"))!,
            u => u.Id == secondTarget.Id);
    }

    [Fact]
    public async Task DeletingAnAccount_RemovesEveryRowItOwns_AndLeavesOtherAccountsWhole()
    {
        var (factory, admin) = await Setup();
        using var _ = factory;
        await Learner(factory, email: "gone@example.test");
        await Learner(factory, email: "stays@example.test");
        var users = (await admin.GetFromJsonAsync<List<AdminUserDto>>("/api/admin/users"))!;
        var gone = (Id: users.Single(u => u.Email == "gone@example.test").Id, Chat: Guid.NewGuid(), Message: 1001L);
        var stays = (Id: users.Single(u => u.Email == "stays@example.test").Id, Chat: Guid.NewGuid(), Message: 2001L);

        // Both own a row in every table that points at AspNetUsers, and both are admins (an AspNetUserRoles row).
        using (var scope = factory.Services.CreateScope())
        {
            var services = scope.ServiceProvider;
            var db = services.GetRequiredService<AppDbContext>();
            foreach (var (id, chat, message) in new[] { gone, stays })
            {
                Seed(db, id, chat, message, factory.Clock.GetUtcNow());
                var email = users.Single(u => u.Id == id).Email;
                Assert.True(await Admin.GrantAsync(services.GetRequiredService<UserManager<IdentityUser>>(),
                    services.GetRequiredService<RoleManager<IdentityRole>>(), email));
            }
            await db.SaveChangesAsync();
        }
        var goneBefore = await RowsOwnedBy(factory, gone);
        var staysBefore = await RowsOwnedBy(factory, stays);
        Assert.All(goneBefore, table => Assert.True(table.Value > 0, $"{table.Key} was not seeded"));
        Assert.Equal(3, (await admin.GetFromJsonAsync<OverviewDto>("/api/admin/overview"))!.Admins);

        Assert.Equal(HttpStatusCode.NoContent,
            (await admin.DeleteAsync($"/api/admin/users/{Uri.EscapeDataString(gone.Id)}")).StatusCode);

        Assert.Equal(goneBefore.ToDictionary(table => table.Key, _ => 0), await RowsOwnedBy(factory, gone));
        Assert.Equal(staysBefore, await RowsOwnedBy(factory, stays));
        var overview = (await admin.GetFromJsonAsync<OverviewDto>("/api/admin/overview"))!;
        Assert.Equal(2, overview.Users);
        Assert.Equal(2, overview.Admins);
        // A second delete of the same account finds nothing, and says so, unlike a route the server lacks.
        var again = await admin.DeleteAsync($"/api/admin/users/{gone.Id}");
        Assert.Equal(HttpStatusCode.NotFound, again.StatusCode);
        Assert.Equal("account_not_found",
            (await again.Content.ReadFromJsonAsync<System.Text.Json.JsonElement>()).GetProperty("error").GetString());
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await factory.CreateClient().DeleteAsync($"/api/admin/users/{stays.Id}")).StatusCode);
    }

    private static void Seed(AppDbContext db, string owner, Guid chat, long message, DateTimeOffset now)
    {
        db.Attempts.Add(new Attempt
        {
            UserId = owner, Id = "attempt-1", Skill = "reading", Score = 1, Duration = 30,
            Timestamp = now.ToUnixTimeMilliseconds(), Label = "A morning routine",
        });
        db.SyncRecords.Add(new SyncRecord { UserId = owner, Store = "words", Id = "w-1", Version = 1, Data = "{}" });
        db.PointLedger.Add(new PointEntry
        {
            UserId = owner, Source = "attempt", SourceId = "attempt-1", Points = 10,
            LocalDate = DateOnly.FromDateTime(now.UtcDateTime), CreatedAt = now,
        });
        db.UserAchievements.Add(new UserAchievement { UserId = owner, Code = "first-step", EarnedAt = now });
        db.GameSessions.Add(new GameSession { Id = Guid.NewGuid(), UserId = owner, QuestionsJson = "[]", StartedAt = now });
        db.LearnerProfiles.Add(new LearnerProfile { UserId = owner, DisplayName = "Learner", ShowOnLeaderboard = true, CreatedAt = now });
        db.Presence.Add(new Presence { UserId = owner, LastSeenAt = now });
        db.Conversations.Add(new Conversation { Id = chat, UserId = owner, CreatedAt = now });
        db.ChatMessages.Add(new ChatMessage { Id = message, ConversationId = chat, Role = "user", Content = "What is a gerund?", CreatedAt = now });
        db.MessageCitations.Add(new MessageCitation { MessageId = message, ChunkId = 1, Rank = 1, Score = 0.9 });
        db.UserClaims.Add(new IdentityUserClaim<string> { UserId = owner, ClaimType = "nickname", ClaimValue = "learner" });
        db.UserLogins.Add(new IdentityUserLogin<string>
        {
            LoginProvider = "Google", ProviderKey = $"google-{owner}", ProviderDisplayName = "Google", UserId = owner,
        });
        db.UserTokens.Add(new IdentityUserToken<string> { UserId = owner, LoginProvider = "EnglishUp", Name = "note", Value = "x" });
    }

    /// <summary>How many rows of each table belong to one account (its chat and message by their ids).</summary>
    private static async Task<Dictionary<string, int>> RowsOwnedBy(ApiFactory factory, (string Id, Guid Chat, long Message) owner)
    {
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var id = owner.Id;
        return new Dictionary<string, int>
        {
            ["MessageCitations"] = await db.MessageCitations.CountAsync(c => c.MessageId == owner.Message),
            ["ChatMessages"] = await db.ChatMessages.CountAsync(m => m.ConversationId == owner.Chat),
            ["Conversations"] = await db.Conversations.CountAsync(c => c.UserId == id),
            ["Attempts"] = await db.Attempts.CountAsync(a => a.UserId == id),
            ["SyncRecords"] = await db.SyncRecords.CountAsync(r => r.UserId == id),
            ["PointLedger"] = await db.PointLedger.CountAsync(p => p.UserId == id),
            ["UserAchievements"] = await db.UserAchievements.CountAsync(a => a.UserId == id),
            ["GameSessions"] = await db.GameSessions.CountAsync(g => g.UserId == id),
            ["LearnerProfiles"] = await db.LearnerProfiles.CountAsync(p => p.UserId == id),
            ["Presence"] = await db.Presence.CountAsync(p => p.UserId == id),
            ["UserClaims"] = await db.UserClaims.CountAsync(c => c.UserId == id),
            ["UserLogins"] = await db.UserLogins.CountAsync(l => l.UserId == id),
            ["UserRoles"] = await db.UserRoles.CountAsync(r => r.UserId == id),
            ["UserTokens"] = await db.UserTokens.CountAsync(t => t.UserId == id),
            ["Users"] = await db.Users.CountAsync(u => u.Id == id),
        };
    }
}
