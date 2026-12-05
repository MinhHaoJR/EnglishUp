using System.IO.Compression;
using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using EnglishUp.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Options;

namespace EnglishUp.Api.Tests;

public class ContentTests
{
    private static object Word(string id, string word = "harbour") => new
    {
        id, word, ipa = "/ˈhɑːbə/", pos = "noun", meaning = "bến cảng", definition = "a sheltered place for boats",
        examples = new[] { "The boats wait in the harbour." }, level = "B1", topic = "travel",
    };

    [Fact]
    public async Task Content_IsPublicToRead_AndOnlyAdminsChangeIt()
    {
        using var factory = new ApiFactory();
        var admin = await AdminTests.Learner(factory, admin: true);
        var learner = await AdminTests.Learner(factory);
        var anonymous = factory.CreateClient();

        var seeded = (await anonymous.GetFromJsonAsync<List<ContentItemDto>>("/api/content"))!;
        Assert.Equal(Content.ReadSeed(Content.SeedFolder).Count, seeded.Count);
        Assert.Equal(HttpStatusCode.Forbidden,
            (await learner.PutAsJsonAsync("/api/admin/content/word/a-1", new { data = Word("a-1") })).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await anonymous.PutAsJsonAsync("/api/admin/content/word/a-1", new { data = Word("a-1") })).StatusCode);

        Assert.Equal(HttpStatusCode.OK,
            (await admin.PutAsJsonAsync("/api/admin/content/word/a-1", new { data = Word("a-1") })).StatusCode);
        var words = (await anonymous.GetFromJsonAsync<List<ContentItemDto>>("/api/content"))!.Where(i => i.Kind == "word").ToList();
        // A new item goes last in its kind.
        Assert.Equal(("a-1", false), (words[^1].Id, words[^1].Hidden));
        Assert.Equal("harbour", words[^1].Data.GetProperty("word").GetString());

        // Saving again edits the same row.
        await admin.PutAsJsonAsync("/api/admin/content/word/a-1", new { data = Word("a-1", "port") });
        var all = (await anonymous.GetFromJsonAsync<List<ContentItemDto>>("/api/content"))!;
        Assert.Equal(seeded.Count + 1, all.Count);
        Assert.Equal("port", all.Single(i => i.Id == "a-1").Data.GetProperty("word").GetString());
    }

    [Theory]
    [InlineData("poem", "a-1")] // unknown kind
    [InlineData("word", "bad id!")] // id format
    [InlineData("word", "a-2")] // data.id differs from the address
    public async Task Save_RejectsBadEnvelopes(string kind, string id)
    {
        using var factory = new ApiFactory();
        var admin = await AdminTests.Learner(factory, admin: true);
        var response = await admin.PutAsJsonAsync($"/api/admin/content/{Uri.EscapeDataString(kind)}/{Uri.EscapeDataString(id)}",
            new { data = Word("a-1") });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
    }

    [Fact]
    public async Task Save_RequiresEachKindsFields()
    {
        using var factory = new ApiFactory();
        var admin = await AdminTests.Learner(factory, admin: true);
        var response = await admin.PutAsJsonAsync("/api/admin/content/word/a-1",
            new { data = new { id = "a-1", word = "harbour", meaning = " " } });
        Assert.Equal(HttpStatusCode.BadRequest, response.StatusCode);
        var body = await response.Content.ReadAsStringAsync();
        Assert.Contains("data.meaning", body);
        Assert.Contains("data.examples", body);
    }

    [Fact]
    public async Task Hide_Show_AndDelete()
    {
        using var factory = new ApiFactory();
        var admin = await AdminTests.Learner(factory, admin: true);
        async Task<ContentItemDto?> Get(string id) =>
            (await admin.GetFromJsonAsync<List<ContentItemDto>>("/api/content"))!.SingleOrDefault(i => i.Id == id);

        Assert.Equal(HttpStatusCode.OK,
            (await admin.PostAsJsonAsync("/api/admin/content/reading/r1/hide", new { hidden = true })).StatusCode);
        Assert.True((await Get("r1"))!.Hidden);
        await admin.PostAsJsonAsync("/api/admin/content/reading/r1/hide", new { hidden = false });
        Assert.False((await Get("r1"))!.Hidden);

        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync("/api/admin/content/reading/r1")).StatusCode);
        Assert.Null(await Get("r1"));
        Assert.Equal(HttpStatusCode.NotFound, (await admin.DeleteAsync("/api/admin/content/reading/r1")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,
            (await admin.PostAsJsonAsync("/api/admin/content/reading/r1/hide", new { hidden = true })).StatusCode);
    }

    [Fact]
    public async Task Content_RevalidatesWithItsETag()
    {
        using var factory = new ApiFactory();
        var admin = await AdminTests.Learner(factory, admin: true);
        var anonymous = factory.CreateClient();
        var first = await anonymous.GetAsync("/api/content");
        var etag = first.Headers.ETag!;

        var again = new HttpRequestMessage(HttpMethod.Get, "/api/content");
        again.Headers.IfNoneMatch.Add(etag);
        Assert.Equal(HttpStatusCode.NotModified, (await anonymous.SendAsync(again)).StatusCode);

        // A proxy that compresses the body may hand the browser a weak copy of the tag; the copy is still current.
        var weak = new HttpRequestMessage(HttpMethod.Get, "/api/content");
        weak.Headers.IfNoneMatch.Add(new System.Net.Http.Headers.EntityTagHeaderValue(etag.Tag, isWeak: true));
        Assert.Equal(HttpStatusCode.NotModified, (await anonymous.SendAsync(weak)).StatusCode);

        // A change gives a new version, so browsers download it.
        await admin.PutAsJsonAsync("/api/admin/content/word/a-1", new { data = Word("a-1") });
        var changed = new HttpRequestMessage(HttpMethod.Get, "/api/content");
        changed.Headers.IfNoneMatch.Add(etag);
        Assert.Equal(HttpStatusCode.OK, (await anonymous.SendAsync(changed)).StatusCode);
    }

    [Fact]
    public async Task OnlyTheLibraryIsCompressed()
    {
        using var factory = new ApiFactory();
        var client = factory.CreateClient();
        HttpRequestMessage Gzip(string path)
        {
            var request = new HttpRequestMessage(HttpMethod.Get, path);
            request.Headers.AcceptEncoding.ParseAdd("gzip");
            return request;
        }

        var library = await client.SendAsync(Gzip("/api/content"));
        Assert.Contains("gzip", library.Content.Headers.ContentEncoding);
        // Signed-in responses carry tokens and personal data, so they are never compressed.
        var learner = await AdminTests.Learner(factory);
        var leaderboard = await learner.SendAsync(Gzip("/api/leaderboard"));
        Assert.Equal(HttpStatusCode.OK, leaderboard.StatusCode);
        Assert.Empty(leaderboard.Content.Headers.ContentEncoding);
    }

    [Fact]
    public async Task TheLibraryIsMadeOncePerVersion_AndSentInTheEncodingAsked()
    {
        using var factory = new ApiFactory();
        var admin = await AdminTests.Learner(factory, admin: true);
        var client = factory.CreateClient();
        async Task<(HttpResponseMessage Response, string Json)> Get(string? acceptEncoding)
        {
            var request = new HttpRequestMessage(HttpMethod.Get, "/api/content");
            if (acceptEncoding is not null) request.Headers.TryAddWithoutValidation("Accept-Encoding", acceptEncoding);
            var response = await client.SendAsync(request);
            Stream body = new MemoryStream(await response.Content.ReadAsByteArrayAsync());
            body = response.Content.Headers.ContentEncoding.SingleOrDefault() switch
            {
                "br" => new BrotliStream(body, CompressionMode.Decompress),
                "gzip" => new GZipStream(body, CompressionMode.Decompress),
                _ => body,
            };
            using var reader = new StreamReader(body);
            return (response, await reader.ReadToEndAsync());
        }

        var (plain, json) = await Get(null);
        Assert.Empty(plain.Content.Headers.ContentEncoding);
        Assert.Contains("Accept-Encoding", plain.Headers.Vary);
        Assert.Equal(Content.ReadSeed(Content.SeedFolder).Count, JsonSerializer.Deserialize<List<JsonElement>>(json)!.Count);
        // Every encoding carries the same JSON; Brotli is preferred unless the browser rates it lower.
        foreach (var (asked, expected) in new (string, string?)[]
                 {
                     ("gzip, deflate, br", "br"), ("gzip", "gzip"), ("br;q=0.5, gzip", "gzip"), ("br;q=0, gzip;q=0", null),
                 })
        {
            var (response, text) = await Get(asked);
            Assert.Equal(expected, response.Content.Headers.ContentEncoding.SingleOrDefault());
            Assert.Equal(json, text);
        }

        // The same body serves every request until an admin change makes a new one.
        var store = factory.Services.GetRequiredService<ContentStore>();
        var options = factory.Services.GetRequiredService<IOptions<Microsoft.AspNetCore.Http.Json.JsonOptions>>()
            .Value.SerializerOptions;
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var made = await store.GetBodyAsync(db, options);
        Assert.Same(made, await store.GetBodyAsync(db, options));
        Assert.Equal(HttpStatusCode.OK,
            (await admin.PutAsJsonAsync("/api/admin/content/word/a-1", new { data = Word("a-1") })).StatusCode);
        var (_, changed) = await Get("br");
        Assert.Contains("\"id\":\"a-1\"", changed);
        Assert.NotSame(made, await store.GetBodyAsync(db, options));
    }

    [Fact]
    public async Task Seed_KeepsAdminEdits_UnlessOverwritten()
    {
        using var factory = new ApiFactory();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var seed = Content.ReadSeed(Content.SeedFolder);
        Assert.Equal(5124, seed.Count(r => r.Kind == "word"));
        Assert.Equal(Content.SeedFiles.Count, seed.Select(r => r.Kind).Distinct().Count());

        var word = await db.ContentItems.SingleAsync(c => c.Kind == "word" && c.Id == seed[0].Id);
        word.Json = word.Json.Insert(1, "\"note\":\"edited\",");
        db.ContentItems.Remove(await db.ContentItems.SingleAsync(c => c.Kind == "reading" && c.Id == "r1"));
        await db.SaveChangesAsync();

        Assert.Equal(new SeedReport(1, 0, seed.Count - 1), await Content.SeedAsync(db, Content.SeedFolder, DateTimeOffset.UtcNow));
        Assert.Contains("edited", (await db.ContentItems.AsNoTracking().SingleAsync(c => c.Id == seed[0].Id && c.Kind == "word")).Json);

        Assert.Equal(new SeedReport(0, 1, seed.Count - 1),
            await Content.SeedAsync(db, Content.SeedFolder, DateTimeOffset.UtcNow, overwrite: true));
        Assert.DoesNotContain("edited", (await db.ContentItems.AsNoTracking().SingleAsync(c => c.Id == seed[0].Id && c.Kind == "word")).Json);

        // An overwrite limited to one kind leaves edits in other kinds alone.
        var guide = await db.ContentItems.SingleAsync(c => c.Kind == "guide" && c.Id == "g-hello");
        guide.Json = guide.Json.Insert(1, "\"note\":\"edited\",");
        word = await db.ContentItems.SingleAsync(c => c.Kind == "word" && c.Id == seed[0].Id);
        word.Json = word.Json.Insert(1, "\"note\":\"edited\",");
        await db.SaveChangesAsync();
        var guides = seed.Count(r => r.Kind == "guide");
        Assert.Equal(new SeedReport(0, 1, guides - 1),
            await Content.SeedAsync(db, Content.SeedFolder, DateTimeOffset.UtcNow, overwrite: true, kind: "guide"));
        Assert.Contains("edited", (await db.ContentItems.AsNoTracking().SingleAsync(c => c.Id == seed[0].Id && c.Kind == "word")).Json);
    }

    /// <summary>A seed listening lesson as JSON, changed by <paramref name="change"/>.</summary>
    private static string Lesson(string id, Action<JsonObject>? change = null)
    {
        var lesson = (JsonObject)JsonNode.Parse(Content.ReadSeed(Content.SeedFolder)
            .Single(r => r.Kind == "listening" && r.Id == id).Json)!;
        change?.Invoke(lesson);
        return lesson.ToJsonString();
    }

    private static List<string> ListeningFields(string json)
    {
        using var document = JsonDocument.Parse(json);
        return Content.ListeningProblems(document.RootElement).Select(p => p.Field).ToList();
    }

    [Fact]
    public void ListeningRules_HoldForTheSeed_AndCatchBrokenLessons()
    {
        var lessons = Content.ReadSeed(Content.SeedFolder).Where(r => r.Kind == "listening").ToList();
        Assert.Equal(300, lessons.Count);
        foreach (var row in lessons)
        {
            using var document = JsonDocument.Parse(row.Json);
            Assert.Empty(Content.Validate("listening", row.Id, document.RootElement));
            Assert.True(document.RootElement.GetProperty("speakers").GetArrayLength() > 0, row.Id);
        }
        // l1 is Mai and Ben; a row saved before the field existed is still valid.
        Assert.Empty(ListeningFields(Lesson("l1", l => l.Remove("speakers"))));
        Assert.Equal(["questions.1.evidence"],
            ListeningFields(Lesson("l1", l => l["questions"]![1]!["evidence"] = "a phrase nobody says")));
        Assert.Equal(["speakers"], ListeningFields(Lesson("l1", l => l["speakers"]!.AsArray().RemoveAt(1))));
        Assert.Equal(["speakers"], ListeningFields(Lesson("l1",
            l => l["speakers"]!.AsArray().Add(new JsonObject { ["name"] = "Ghost", ["gender"] = "female" }))));
        Assert.Equal(["speakers"], ListeningFields(Lesson("l1",
            l => l["speakers"]!.AsArray().Add(new JsonObject { ["name"] = "Mai", ["gender"] = "female" }))));
        Assert.Equal(["speakers"], ListeningFields(Lesson("l1", l => l["speakers"]![0]!["gender"] = "robot")));
    }

    [Fact]
    public async Task Save_RefusesAListeningLessonTheAppWouldSkip()
    {
        using var factory = new ApiFactory();
        var admin = await AdminTests.Learner(factory, admin: true);
        Task<HttpResponseMessage> Save(string json) => admin.PutAsync("/api/admin/content/listening/l1",
            new StringContent($"{{\"data\":{json}}}", System.Text.Encoding.UTF8, "application/json"));

        var bad = await Save(Lesson("l1", l => l["questions"]![1]!["evidence"] = "a phrase nobody says"));
        Assert.Equal(HttpStatusCode.BadRequest, bad.StatusCode);
        Assert.Contains("data.questions.1.evidence", await bad.Content.ReadAsStringAsync());
        Assert.Equal(HttpStatusCode.OK, (await Save(Lesson("l1", l => l["speakers"]![1]!["gender"] = "female"))).StatusCode);
    }

    [Fact]
    public async Task SeedFill_AddsTheNewField_AndKeepsAdminEdits()
    {
        using var factory = new ApiFactory();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var before = DateTimeOffset.UtcNow.AddDays(-30);
        var rows = await db.ContentItems.Where(c => c.Kind == "listening").ToListAsync();
        // Rows from before the speakers existed: l1 as seeded, l2 retitled by an admin, l3 with a speaker renamed.
        void Old(string id, string json, string by)
        {
            var row = rows.Single(r => r.Id == id);
            (row.Json, row.UpdatedBy, row.UpdatedAt) = (json, by, before);
        }
        Old("l1", Lesson("l1", l => l.Remove("speakers")), "seed");
        Old("l2", Lesson("l2", l => { l.Remove("speakers"); l["title"] = "Platform change"; }), "admin@example.test");
        Old("l3", Lesson("l3", l =>
        {
            l.Remove("speakers");
            foreach (var line in l["lines"]!.AsArray())
                if (line!["speaker"]!.GetValue<string>() == "Customer") line["speaker"] = "Diner";
        }), "admin@example.test");
        await db.SaveChangesAsync();

        var now = DateTimeOffset.UtcNow;
        Assert.Equal(new SeedReport(0, 2, rows.Count - 3, 1),
            await Content.SeedAsync(db, Content.SeedFolder, now, kind: "listening", fill: true));
        var saved = await db.ContentItems.AsNoTracking().Where(c => c.Kind == "listening").ToDictionaryAsync(c => c.Id);
        Assert.Equal(["Mai", "Ben"], JsonNode.Parse(saved["l1"].Json)!["speakers"]!.AsArray()
            .Select(s => s!["name"]!.GetValue<string>()));
        Assert.Equal(now, saved["l1"].UpdatedAt);
        var edited = JsonNode.Parse(saved["l2"].Json)!;
        Assert.Equal("Platform change", edited["title"]!.GetValue<string>());
        Assert.NotNull(edited["speakers"]);
        Assert.Equal("admin@example.test", saved["l2"].UpdatedBy);
        // Seed speakers would not match the renamed one, so that row stays as it was.
        Assert.Null(JsonNode.Parse(saved["l3"].Json)!["speakers"]);
        Assert.Equal(before, saved["l3"].UpdatedAt);
        // Nothing is left to add the second time.
        Assert.Equal(new SeedReport(0, 0, rows.Count - 1, 1),
            await Content.SeedAsync(db, Content.SeedFolder, now, kind: "listening", fill: true));
    }

    [Fact]
    public async Task AdminChanges_ReachTheAssistantAtOnce()
    {
        using var factory = new ApiFactory();
        var admin = await AdminTests.Learner(factory, admin: true);
        async Task<KnowledgeChunk?> Chunk()
        {
            using var scope = factory.Services.CreateScope();
            return await scope.ServiceProvider.GetRequiredService<AppDbContext>().KnowledgeChunks
                .SingleOrDefaultAsync(c => c.SourceType == "word" && c.SourceId == "a-1");
        }

        await admin.PutAsJsonAsync("/api/admin/content/word/a-1", new { data = Word("a-1") });
        Assert.Contains("bến cảng", (await Chunk())!.Text);
        await admin.PutAsJsonAsync("/api/admin/content/word/a-1", new { data = Word("a-1", "port") });
        Assert.Equal("port", (await Chunk())!.Title);

        await admin.PostAsJsonAsync("/api/admin/content/word/a-1/hide", new { hidden = true });
        Assert.Null(await Chunk());
        await admin.PostAsJsonAsync("/api/admin/content/word/a-1/hide", new { hidden = false });
        Assert.NotNull(await Chunk());
        await admin.DeleteAsync("/api/admin/content/word/a-1");
        Assert.Null(await Chunk());
    }
}
