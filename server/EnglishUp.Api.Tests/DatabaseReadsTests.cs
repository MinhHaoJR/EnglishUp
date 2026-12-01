using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using EnglishUp.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace EnglishUp.Api.Tests;

/// <summary>
/// Supabase's free plan counts every byte read out of the database, so the API keeps the lesson library in memory,
/// answers a returning learner's 304 from the version alone, and compares tutor chunks without their vectors.
/// </summary>
public class DatabaseReadsTests
{
    private static object Word(string id, string word) => new
    {
        id, word, ipa = "/x/", pos = "noun", meaning = "nghĩa", definition = "a definition",
        examples = new[] { $"An example with {word}." }, level = "B1", topic = "travel",
    };

    private static async Task<HttpResponseMessage> Library(HttpClient client, string? etag = null)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/content");
        if (etag is not null) request.Headers.IfNoneMatch.Add(EntityTagHeaderValue.Parse(etag));
        return await client.SendAsync(request);
    }

    [Fact]
    public async Task AReturningLearnersCopyIsConfirmedWithoutReadingTheLibrary()
    {
        using var factory = new ApiFactory();
        var store = factory.Services.GetRequiredService<ContentStore>();
        var client = factory.CreateClient();

        var first = await Library(client);
        Assert.Equal(HttpStatusCode.OK, first.StatusCode);
        var etag = first.Headers.ETag!.Tag;
        Assert.True(store.Loaded);

        // As after the API wakes up: nothing in memory. The learner's copy is current, so only the version is read.
        store.Invalidate();
        var again = await Library(client, etag);
        Assert.Equal(HttpStatusCode.NotModified, again.StatusCode);
        Assert.Equal(etag, again.Headers.ETag!.Tag);
        Assert.False(store.Loaded);

        // The version worked out from the database is the one the full library carries.
        var full = await Library(client);
        Assert.Equal(etag, full.Headers.ETag!.Tag);
        Assert.True(store.Loaded);
    }

    [Fact]
    public async Task AnAdminsChangesUpdateTheLibraryInMemoryWithoutReadingItAgain()
    {
        using var factory = new ApiFactory();
        var store = factory.Services.GetRequiredService<ContentStore>();
        var admin = await AdminTests.Learner(factory, admin: true);
        var before = (await Library(admin)).Headers.ETag!.Tag;

        Assert.Equal(HttpStatusCode.OK,
            (await admin.PutAsJsonAsync("/api/admin/content/word/cache-1", new { data = Word("cache-1", "lantern") })).StatusCode);
        Assert.True(store.Loaded);
        var added = await Library(admin);
        var etag = added.Headers.ETag!.Tag;
        Assert.NotEqual(before, etag);
        var rows = await added.Content.ReadFromJsonAsync<List<JsonElement>>();
        Assert.Contains(rows!, r => r.GetProperty("id").GetString() == "cache-1"
            && r.GetProperty("data").GetProperty("word").GetString() == "lantern");

        // The version kept in memory is the one the database gives after a restart.
        store.Invalidate();
        Assert.Equal(HttpStatusCode.NotModified, (await Library(admin, etag)).StatusCode);

        await Library(admin);
        Assert.Equal(HttpStatusCode.OK,
            (await admin.PostAsJsonAsync("/api/admin/content/word/cache-1/hide", new { hidden = true })).StatusCode);
        Assert.True(store.Loaded);
        var hidden = await (await Library(admin)).Content.ReadFromJsonAsync<List<JsonElement>>();
        Assert.True(hidden!.Single(r => r.GetProperty("id").GetString() == "cache-1").GetProperty("hidden").GetBoolean());

        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync("/api/admin/content/word/cache-1")).StatusCode);
        Assert.True(store.Loaded);
        var after = await (await Library(admin)).Content.ReadFromJsonAsync<List<JsonElement>>();
        Assert.DoesNotContain(after!, r => r.GetProperty("id").GetString() == "cache-1");
        Assert.Equal(rows!.Count - 1, after!.Count);
    }

    [Fact]
    public async Task IngestEmbedsOnlyWhatChangedAndUpdatesChunksItNeverLoaded()
    {
        using var factory = new ApiFactory();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        db.KnowledgeChunks.RemoveRange(db.KnowledgeChunks);
        await db.SaveChangesAsync();
        var embedder = new FakeEmbedder();
        List<ChunkSource> sources =
        [
            new("word", "w-1", "lantern", "A lamp in a case."),
            new("word", "w-2", "harbour", "A place for boats."),
            new("word", "w-3", "meadow", "A field of grass."),
        ];

        var first = await Knowledge.IngestAsync(db, embedder, sources);
        Assert.Equal((3, 0, 0), (first.Added, first.Updated, first.Removed));
        db.ChangeTracker.Clear();
        var untouched = (await db.KnowledgeChunks.AsNoTracking().SingleAsync(c => c.SourceId == "w-2")).Embedding.ToArray();

        // One text changed, one item is gone, and the same source listed twice is embedded once.
        List<ChunkSource> next =
        [
            new("word", "w-1", "lantern", "A lamp with a handle."),
            new("word", "w-2", "harbour", "A place for boats."),
            new("word", "w-2", "harbour", "A place for boats."),
        ];
        var second = await Knowledge.IngestAsync(db, embedder, next);
        Assert.Equal((0, 1, 1, 1), (second.Added, second.Updated, second.Unchanged, second.Removed));
        db.ChangeTracker.Clear();

        var chunks = await db.KnowledgeChunks.AsNoTracking().OrderBy(c => c.SourceId).ToListAsync();
        Assert.Equal(["w-1", "w-2"], chunks.Select(c => c.SourceId));
        Assert.Equal("A lamp with a handle.", chunks[0].Text);
        Assert.Equal(next[0].Hash, chunks[0].ContentHash);
        Assert.Equal(embedder.Model, chunks[0].EmbeddingModel);
        Assert.Equal(untouched, chunks[1].Embedding.ToArray());

        var keys = await Knowledge.ChunkKeysAsync(db);
        Assert.Equal(chunks.Select(c => (c.Id, c.ContentHash)), keys.OrderBy(k => k.SourceId).Select(k => (k.Id, k.ContentHash)));
    }

    [Fact]
    public async Task TheRagPagesUseTheLibraryInMemory()
    {
        using var factory = new ApiFactory();
        var store = factory.Services.GetRequiredService<ContentStore>();
        var admin = await AdminTests.Learner(factory, admin: true);
        store.Invalidate();

        var status = await admin.GetFromJsonAsync<JsonElement>("/api/admin/rag/status");
        Assert.True(status.GetProperty("totalSources").GetInt32() > 0);
        Assert.True(store.Loaded);
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync("/api/admin/rag/chunks?page=0&pageSize=5")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await admin.PostAsJsonAsync("/api/admin/rag/cleanup", new { })).StatusCode);
    }
}
