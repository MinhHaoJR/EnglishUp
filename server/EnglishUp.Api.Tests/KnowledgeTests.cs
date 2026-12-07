using System.Net;
using System.Net.Http.Json;
using System.Text.RegularExpressions;
using EnglishUp.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace EnglishUp.Api.Tests;

/// <summary>Bag-of-words vectors: texts sharing words point the same way, so ranking is predictable offline.</summary>
public class FakeEmbedder : IEmbedder
{
    private const int Size = 4096;
    public string Model { get; set; } = "fake-embedding";
    public int Calls { get; private set; }
    public HttpStatusCode? Failure { get; set; }

    /// <summary>Document calls that fail with 429 before one succeeds.</summary>
    public int RateLimited { get; set; }
    public bool DailyQuota { get; set; }

    public Task<float[][]> EmbedDocumentsAsync(IReadOnlyList<ChunkSource> chunks, CancellationToken ct = default)
    {
        Calls++;
        if (DailyQuota) throw new DailyQuotaException();
        if (RateLimited-- > 0) throw new HttpRequestException("fake", null, HttpStatusCode.TooManyRequests);
        return Task.FromResult(chunks.Select(c => Vector(c.Title + " " + c.Text)).ToArray());
    }

    public Task<float[]> EmbedQueryAsync(string query, CancellationToken ct = default)
    {
        Calls++;
        if (Failure is { } status) throw new HttpRequestException("fake", null, status);
        return Task.FromResult(Vector(query));
    }

    private static float[] Vector(string text)
    {
        var vector = new float[Size];
        foreach (Match word in Regex.Matches(text.ToLowerInvariant(), "[a-z]+"))
        {
            // FNV-1a: string.GetHashCode changes per run, which would make rankings flaky.
            var hash = 2166136261u;
            foreach (var ch in word.Value) hash = (hash ^ ch) * 16777619u;
            vector[hash % Size]++;
        }
        return vector;
    }
}

public class KnowledgeTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private static readonly string Content = Path.Combine(AppContext.BaseDirectory, "Content");

    private static AppDbContext NewDb() =>
        new(new DbContextOptionsBuilder<AppDbContext>().UseInMemoryDatabase(Guid.NewGuid().ToString()).Options);

    [Fact]
    public void BuildChunks_CoversEveryContentFileOnce()
    {
        var chunks = Knowledge.BuildChunks(EnglishUp.Api.Content.ReadSeed(Content));
        var counts = chunks.GroupBy(c => c.SourceType).ToDictionary(g => g.Key, g => g.Count());
        Assert.Equal(5124, counts["word"]);
        Assert.Equal(300, counts["reading"]);
        Assert.Equal(300, counts["listening"]);
        Assert.Equal(300, counts["writing"]);
        Assert.Equal(113, counts["grammar"]); // 100 sentence patterns and 13 tenses
        Assert.Equal(350, counts["guide"]);
        Assert.Equal(5, counts["roadmap"]);
        Assert.Equal(133, counts["quiz"]);
        Assert.Equal(72, counts["relation"]);
        Assert.Equal(300, counts["speaking"]);
        Assert.DoesNotContain("dictation", counts.Keys);
        Assert.DoesNotContain("translation", counts.Keys);
        Assert.Equal(chunks.Count, chunks.Select(c => (c.SourceType, c.SourceId)).Distinct().Count());
        // Chunks over the column sizes are cut, so seed lessons must stay clear of them: a cut one ends near the limit.
        Assert.All(chunks, c => Assert.True(
            c.Title.Length < Knowledge.MaxChunkTitle - 20 && c.Text.Length < Knowledge.MaxChunkText - 100, c.SourceId));
        var routine = chunks.Single(c => c is { SourceType: "word", Title: "routine" });
        Assert.Contains("Vietnamese meaning:", routine.Text);
        // A grammar question reads as the right sentence and keeps its explanation; a relation keeps its usage note.
        var quiz = chunks.Single(c => c is { SourceType: "quiz", SourceId: "q-a1-001" });
        Assert.Equal("She walks to school every day.", quiz.Title);
        Assert.Contains("Explanation (Vietnamese):", quiz.Text);
        Assert.Contains("Tenses (Thì động từ)", quiz.Text);
        var big = chunks.Single(c => c is { SourceType: "relation", Title: "big" });
        Assert.Contains("Synonym: large", big.Text);
        Assert.Contains("Usage note:", big.Text);
        // Website overview, outside-site Q&A, basic everyday communication and Yes/No guides are indexed.
        Assert.Contains(chunks, c => c is { SourceType: "guide", SourceId: "g-web-overview" });
        Assert.Contains(chunks, c => c is { SourceType: "guide", SourceId: "g-web-ask-outside" });
        Assert.Contains(chunks, c => c is { SourceType: "guide", SourceId: "g-p-morning-greetings" });
        Assert.Contains(chunks, c => c is { SourceType: "guide", SourceId: "g-p-yes-no-negative-q" });
    }

    [Fact]
    public void BuildChunks_SkipsHiddenBrokenAndPracticeRows()
    {
        var chunks = Knowledge.BuildChunks([
            new ContentItem { Kind = "word", Id = "a-new", Position = 1, Json = """
                {"id":"a-new","word":"harbour","ipa":"","pos":"noun","meaning":"bến cảng","definition":"a place for boats",
                 "examples":["Boats wait in the harbour."],"level":"B1","topic":"travel"}
                """ },
            new ContentItem { Kind = "structure", Id = "s1", Json = """
                {"id":"s1","group":"x","formula":"S + V","meaning":"m","example":"e","key":"k","options":["a","b"],"translation":"t"}
                """ },
            new ContentItem { Kind = "reading", Id = "r-hidden", Hidden = true, Json = """{"id":"r-hidden","title":"t","level":"A1","topic":"x","text":"y"}""" },
            new ContentItem { Kind = "word", Id = "a-broken", Json = """{"id":"a-broken"}""" },
            new ContentItem { Kind = "word", Id = "a-other", Json = """{"id":"another","word":"w","meaning":"m","examples":[]}""" },
            new ContentItem { Kind = "speaking", Id = "a-talk", Json = """{"id":"a-talk","title":"Talk"}""" },
            new ContentItem { Kind = "dictation", Id = "d1", Json = """{"id":"d1","level":"A2","topic":"x","text":"I walk."}""" },
        ]);

        // Patterns come before words, so lessons are embedded first.
        Assert.Equal(["s1", "a-new"], chunks.Select(c => c.SourceId));
        Assert.Contains("bến cảng", chunks[1].Text);
    }

    private static ContentItem Reading(string title, string text) => new()
    {
        Kind = "reading", Id = "long", Json = System.Text.Json.JsonSerializer.Serialize(
            new { id = "long", title, level = "B2", topic = "travel", text }),
    };

    [Fact]
    public async Task ALongLesson_IsCutToTheColumnSizes_WhenItIsIndexed()
    {
        using var db = NewDb();
        var chunkType = db.Model.FindEntityType(typeof(KnowledgeChunk))!;
        var maxTitle = chunkType.FindProperty(nameof(KnowledgeChunk.Title))!.GetMaxLength()!.Value;
        var maxText = chunkType.FindProperty(nameof(KnowledgeChunk.Text))!.GetMaxLength()!.Value;
        var row = Reading(string.Join(' ', Enumerable.Repeat("harbour", 60)),
            string.Join(' ', Enumerable.Repeat("lighthouse", 700)));

        // The in-memory database accepts any length, so the limits are checked here.
        void Fits(string title, string text)
        {
            Assert.InRange(title.Length, maxTitle - 20, maxTitle);
            Assert.InRange(text.Length, maxText - 20, maxText);
            Assert.EndsWith(" harbour", title);
            Assert.EndsWith(" lighthouse", text);
        }

        await Knowledge.IngestAsync(db, new FakeEmbedder(), Knowledge.BuildChunks([row]));
        var ingested = await db.KnowledgeChunks.SingleAsync();
        Fits(ingested.Title, ingested.Text);

        // An admin's save takes the other path to the same table.
        db.ContentItems.Add(row);
        db.KnowledgeChunks.Remove(ingested);
        await db.SaveChangesAsync();
        await Knowledge.SyncAsync(db, new FakeEmbedder(), "reading", "long");
        var synced = await db.KnowledgeChunks.SingleAsync();
        Fits(synced.Title, synced.Text);
    }

    [Fact]
    public void ALongLessonWithoutSpaces_IsCutBetweenCharacters()
    {
        // Each emoji is two UTF-16 units; a single "a" in front puts the limit in the middle of one.
        var chunk = Knowledge.BuildChunks([Reading("a" + string.Concat(Enumerable.Repeat("😀", 200)),
            string.Concat(Enumerable.Repeat("😀", 3000)))]).Single();

        var strict = new System.Text.UTF8Encoding(false, throwOnInvalidBytes: true);
        strict.GetBytes(chunk.Title + chunk.Text);
        Assert.InRange(chunk.Title.Length, Knowledge.MaxChunkTitle - 1, Knowledge.MaxChunkTitle);
        Assert.InRange(chunk.Text.Length, Knowledge.MaxChunkText - 1, Knowledge.MaxChunkText);
    }

    [Fact]
    public async Task Ingest_EmbedsOnlyNewOrChangedChunks()
    {
        using var db = NewDb();
        var embedder = new FakeEmbedder();
        List<ChunkSource> sources =
        [
            new("word", "1", "apple", "a fruit"), new("word", "2", "book", "pages to read"),
            new("reading", "r1", "Morning", "Linh walks to the park."),
        ];
        Assert.Equal(new IngestReport(3, 0, 0, 0), await Knowledge.IngestAsync(db, embedder, sources, batchSize: 2));
        Assert.Equal(2, embedder.Calls);

        Assert.Equal(new IngestReport(0, 0, 3, 0), await Knowledge.IngestAsync(db, embedder, sources));
        Assert.Equal(2, embedder.Calls);

        sources = [sources[0] with { Text = "a red fruit" }, sources[2]];
        Assert.Equal(new IngestReport(0, 1, 1, 1), await Knowledge.IngestAsync(db, embedder, sources));
        Assert.Equal("a red fruit", (await db.KnowledgeChunks.SingleAsync(c => c.SourceId == "1")).Text);

        sources = [.. sources, new("word", "3", "cat", "a pet"), new("word", "4", "dog", "another pet")];
        Assert.Equal(new IngestReport(1, 0, 2, 0, 1), await Knowledge.IngestAsync(db, embedder, sources, max: 1));
        Assert.Equal(new IngestReport(1, 0, 3, 0), await Knowledge.IngestAsync(db, embedder, sources));
        sources = sources[..2];
        await Knowledge.IngestAsync(db, embedder, sources);

        embedder.Model = "fake-embedding-v2";
        Assert.Equal(new IngestReport(0, 2, 0, 0), await Knowledge.IngestAsync(db, embedder, sources));
        Assert.All(await db.KnowledgeChunks.ToListAsync(), c => Assert.Equal("fake-embedding-v2", c.EmbeddingModel));
    }

    [Fact]
    public async Task Ingest_WaitsOutRateLimitsButStopsAfterMaxTries()
    {
        using var db = NewDb();
        List<ChunkSource> sources = [new("word", "1", "apple", "a fruit")];
        var embedder = new FakeEmbedder { RateLimited = 2 };
        Assert.Equal(1, (await Knowledge.IngestAsync(db, embedder, sources, retryAfter: TimeSpan.Zero)).Added);
        Assert.Equal(3, embedder.Calls);

        embedder = new FakeEmbedder { RateLimited = Gemini.MaxTries };
        sources = [new("word", "2", "book", "pages")];
        await Assert.ThrowsAsync<HttpRequestException>(() =>
            Knowledge.IngestAsync(db, embedder, sources, retryAfter: TimeSpan.Zero));
        Assert.Equal(Gemini.MaxTries, embedder.Calls);

        embedder = new FakeEmbedder { DailyQuota = true };
        await Assert.ThrowsAsync<DailyQuotaException>(() =>
            Knowledge.IngestAsync(db, embedder, sources, retryAfter: TimeSpan.FromHours(1)));
        Assert.Equal(1, embedder.Calls);
    }

    private Task<HttpClient> AdminClient() => AdminTests.Learner(factory, admin: true);

    [Fact]
    public async Task Search_IsForAdmins_SoLearnersCannotSpendTheEmbeddingQuota()
    {
        var embedder = (FakeEmbedder)factory.Services.GetRequiredService<IEmbedder>();
        var learner = await factory.SignedInClient();
        var calls = embedder.Calls;
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await factory.CreateClient().GetAsync("/api/knowledge/search?q=routine")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await learner.GetAsync("/api/knowledge/search?q=routine")).StatusCode);
        Assert.Equal(calls, embedder.Calls);
    }

    [Fact]
    public async Task Search_RequiresValidInput()
    {
        var client = await AdminClient();
        foreach (var query in new[] { "q=", "q=%20%20", $"q={new string('a', Knowledge.MaxQueryLength + 1)}", "q=routine&k=0", "q=routine&k=11" })
            Assert.Equal(HttpStatusCode.BadRequest, (await client.GetAsync($"/api/knowledge/search?{query}")).StatusCode);
    }

    [Fact]
    public async Task Search_RanksTheMatchingContentFirst()
    {
        using (var scope = factory.Services.CreateScope())
            await Knowledge.IngestAsync(scope.ServiceProvider.GetRequiredService<AppDbContext>(),
                scope.ServiceProvider.GetRequiredService<IEmbedder>(), Knowledge.BuildChunks(EnglishUp.Api.Content.ReadSeed(Content)));
        var client = await AdminClient();

        var hits = await client.GetFromJsonAsync<List<SearchHit>>("/api/knowledge/search?q=routine&k=3");
        Assert.Equal(3, hits!.Count);
        Assert.Equal(("word", "routine"), (hits[0].SourceType, hits[0].Title));
        Assert.True(hits[0].Score > hits[1].Score);

        var plans = await client.GetFromJsonAsync<List<SearchHit>>(
            "/api/knowledge/search?q=" + Uri.EscapeDataString("Mai Ben Saturday birthday gift bookshop"));
        Assert.Equal(("listening", "l1"), (plans![0].SourceType, plans[0].SourceId));

        var pattern = await client.GetFromJsonAsync<List<SearchHit>>(
            "/api/knowledge/search?q=" + Uri.EscapeDataString("enjoy painting or enjoy to paint"));
        // The fake embedder only counts shared words, so assert the pattern reaches the tutor's five sources.
        Assert.Contains(pattern!, h => (h.SourceType, h.SourceId) == ("grammar", "s026"));
        Assert.Equal(5, plans.Count);
    }

    [Fact]
    public async Task Search_ReportsAQuotaLimitAs503()
    {
        var embedder = (FakeEmbedder)factory.Services.GetRequiredService<IEmbedder>();
        embedder.Failure = HttpStatusCode.TooManyRequests;
        try
        {
            var response = await (await AdminClient()).GetAsync("/api/knowledge/search?q=routine");
            Assert.Equal(HttpStatusCode.ServiceUnavailable, response.StatusCode);
            Assert.Contains("quota", await response.Content.ReadAsStringAsync());
        }
        finally
        {
            embedder.Failure = null;
        }
    }

    [Fact]
    public async Task AdminRag_ManagesStatusIngestCleanupSearchAndDeletion()
    {
        using var localFactory = new ApiFactory();
        var learner = await AdminTests.Learner(localFactory);
        var admin = await AdminTests.Learner(localFactory, admin: true);

        Assert.Equal(HttpStatusCode.Forbidden, (await learner.GetAsync("/api/admin/rag/status")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await learner.PostAsJsonAsync("/api/admin/rag/ingest", new { max = 10 })).StatusCode);

        using (var scope = localFactory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            db.KnowledgeChunks.RemoveRange(db.KnowledgeChunks);
            db.ContentItems.RemoveRange(db.ContentItems);
            await db.SaveChangesAsync();
            db.ContentItems.AddRange(
                new ContentItem
                {
                    Kind = "word",
                    Id = "w-rag-1",
                    Position = 0,
                    Json = """{"id":"w-rag-1","word":"resilient","ipa":"/rɪˈzɪliənt/","pos":"adjective","meaning":"kiên cường","definition":"able to recover quickly","examples":["Learners stay resilient."],"level":"B2","topic":"mindset"}""",
                },
                new ContentItem
                {
                    Kind = "guide",
                    Id = "g-rag-1",
                    Position = 0,
                    Json = """{"id":"g-rag-1","category":"overview","question":{"vi":"EnglishUp là gì?","en":"What is EnglishUp?"},"answer":{"vi":"Ứng dụng luyện tiếng Anh.","en":"An English learning app."},"keywords":[]}""",
                });
            await db.SaveChangesAsync();
        }

        var status = await admin.GetFromJsonAsync<RagStatusDto>("/api/admin/rag/status");
        Assert.Equal(2, status!.TotalSources);
        Assert.Equal(0, status.Embedded);
        Assert.Equal(2, status.Pending);

        // Ingesting only "guide" embeds 1 without removing or touching "word" sources.
        var ingestGuide = await (await admin.PostAsJsonAsync("/api/admin/rag/ingest", new { max = 50, sourceType = "guide" }))
            .Content.ReadFromJsonAsync<IngestReport>();
        Assert.Equal(1, ingestGuide!.Added);
        Assert.Equal(0, ingestGuide.Remaining);

        var ingestWord = await (await admin.PostAsJsonAsync("/api/admin/rag/ingest", new { max = 50 }))
            .Content.ReadFromJsonAsync<IngestReport>();
        Assert.Equal(1, ingestWord!.Added);
        Assert.Equal(1, ingestWord.Unchanged);

        var page = await admin.GetFromJsonAsync<RagChunkPageDto>("/api/admin/rag/chunks?q=resilient");
        Assert.Equal(1, page!.Total);
        Assert.Equal("word", page.Items[0].SourceType);
        Assert.False(page.Items[0].Stale);

        var hits = await (await admin.PostAsJsonAsync("/api/admin/rag/search", new { query = "resilient", k = 3 }))
            .Content.ReadFromJsonAsync<List<SearchHit>>();
        Assert.Equal("w-rag-1", hits![0].SourceId);

        // Hiding the word turns its existing chunk stale until cleanup runs.
        using (var scope = localFactory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            var word = await db.ContentItems.FindAsync("word", "w-rag-1");
            word!.Hidden = true;
            // Changed outside the API, as the seed command does: the time stamp tells the RAG page to read it again.
            word.UpdatedAt = DateTimeOffset.UtcNow;
            await db.SaveChangesAsync();
        }
        status = await admin.GetFromJsonAsync<RagStatusDto>("/api/admin/rag/status");
        Assert.Equal(1, status!.Stale);

        var cleanup = await (await admin.PostAsync("/api/admin/rag/cleanup", null)).Content.ReadFromJsonAsync<RagCleanupResult>();
        Assert.Equal(1, cleanup!.Removed);

        var remaining = await admin.GetFromJsonAsync<RagChunkPageDto>("/api/admin/rag/chunks");
        var guideChunkId = Assert.Single(remaining!.Items).Id;
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/admin/rag/chunks/{guideChunkId}")).StatusCode);
        Assert.Equal(0, (await admin.GetFromJsonAsync<RagStatusDto>("/api/admin/rag/status"))!.TotalChunks);
    }

    [Fact]
    public async Task QueryEmbeddingCache_ReusesVectorsForEquivalentQueries_AcrossWhitespaceAndCase()
    {
        var embedder = new FakeEmbedder();
        var cache = new QueryEmbeddingCache();

        var first = await cache.GetOrEmbedAsync(embedder, "  Gọi  món ở nhà hàng? ");
        var second = await cache.GetOrEmbedAsync(embedder, "gọi món ở nhà hàng?");
        Assert.Same(first, second);
        Assert.Equal(1, embedder.Calls);

        embedder.Model = "other-embedding-model";
        await cache.GetOrEmbedAsync(embedder, "gọi món ở nhà hàng?");
        Assert.Equal(2, embedder.Calls);
    }

    [Fact]
    public async Task SearchHitsCache_ReusesTopHits_AndInvalidatesOnBump()
    {
        using var db = NewDb();
        var embedder = new FakeEmbedder();
        List<ChunkSource> sources =
        [
            new("word", "w-cache-1", "apple", "apple"),
            new("word", "w-cache-2", "banana", "banana"),
        ];
        await Knowledge.IngestAsync(db, embedder, sources);
        var callsAfterIngest = embedder.Calls;
        var cache = new QueryEmbeddingCache();

        var first = await cache.SearchHitsAsync(db, embedder, "  apple  ", 1);
        Assert.Equal(callsAfterIngest + 1, embedder.Calls);
        Assert.Equal("w-cache-1", Assert.Single(first).SourceId);

        db.KnowledgeChunks.RemoveRange(db.KnowledgeChunks.Where(c => c.SourceId == "w-cache-1"));
        await db.SaveChangesAsync();

        var second = await cache.SearchHitsAsync(db, embedder, "APPLE", 1);
        Assert.Equal(callsAfterIngest + 1, embedder.Calls);
        Assert.Equal("w-cache-1", Assert.Single(second).SourceId);

        Knowledge.BumpCacheVersion();
        var third = await cache.SearchHitsAsync(db, embedder, "apple", 1);
        Assert.Equal("w-cache-2", Assert.Single(third).SourceId);
    }
}
