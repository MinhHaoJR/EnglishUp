using System.Collections.Concurrent;
using System.Net;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using EnglishUp.Api.Data;
using Microsoft.EntityFrameworkCore;
using Pgvector;
using Pgvector.EntityFrameworkCore;

namespace EnglishUp.Api;

/// <summary>One piece of learning content before it is embedded.</summary>
public record ChunkSource(string SourceType, string SourceId, string Title, string Text)
{
    public string Hash => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(Title + "\n" + Text)));
}

public record SearchHit(int ChunkId, string SourceType, string SourceId, string Title, string Text, double Score);

/// <summary>Remaining: chunks still to embed because the run hit its <c>max</c>.</summary>
public record IngestReport(int Added, int Updated, int Unchanged, int Removed, int Remaining = 0);
public record RagSourceStatsDto(string SourceType, int TotalSources, int Embedded, int Pending, int Stale);
public record RagStatusDto(string EmbeddingModel, int TotalChunks, int TotalSources, int Embedded, int Pending, int Stale, List<RagSourceStatsDto> ByType);
public record RagChunkDto(int Id, string SourceType, string SourceId, string Title, string Text, string EmbeddingModel, string ContentHash, bool Stale);
public record RagChunkPageDto(int Total, int Page, int PageSize, List<RagChunkDto> Items);
public record RagIngestRequest(int? Max, string? SourceType);
public record RagCleanupResult(int Removed);
public record RagSearchRequest(string? Query, int? K);

/// <summary>Turns text into vectors; Gemini in the app, a deterministic fake in tests.</summary>
public interface IEmbedder
{
    string Model { get; }
    Task<float[][]> EmbedDocumentsAsync(IReadOnlyList<ChunkSource> chunks, CancellationToken ct = default);
    Task<float[]> EmbedQueryAsync(string query, CancellationToken ct = default);
}

/// <summary>Gemini embedContent client; the key comes from user-secrets or the environment, never the client.</summary>
public class GeminiEmbedder(HttpClient http, IConfiguration config) : IEmbedder
{
    public const int Dimensions = 768;
    private const int BatchLimit = 100;
    public string Model => config["Gemini:EmbeddingModel"] ?? "gemini-embedding-2";

    // gemini-embedding-2 takes no task_type; the docs ask for these prefixes instead.
    public Task<float[][]> EmbedDocumentsAsync(IReadOnlyList<ChunkSource> chunks, CancellationToken ct = default) =>
        EmbedAsync(chunks.Select(c => $"title: {c.Title} | text: {c.Text}").ToList(), ct);

    public async Task<float[]> EmbedQueryAsync(string query, CancellationToken ct = default) =>
        (await EmbedAsync([$"task: question answering | query: {query}"], ct))[0];

    private async Task<float[][]> EmbedAsync(IReadOnlyList<string> texts, CancellationToken ct)
    {
        var vectors = new List<float[]>();
        foreach (var batch in texts.Chunk(BatchLimit))
        {
            var body = await Gemini.PostAsync<BatchResponse>(http, config, Model, "batchEmbedContents", new
            {
                requests = batch.Select(text => new
                {
                    model = $"models/{Model}",
                    content = new { parts = new[] { new { text } } },
                    outputDimensionality = Dimensions,
                }),
            }, ct);
            vectors.AddRange(body.Embeddings.Select(e => e.Values));
        }
        return [.. vectors];
    }

    private record BatchResponse(List<Embedding> Embeddings);
    private record Embedding(float[] Values);
}

/// <summary>
/// Bounded in-memory cache of query vectors and top-k search hits, so repeated, starter or shared questions
/// skip both the Gemini embedding HTTP call and redundant pgvector database queries.
/// </summary>
public sealed class QueryEmbeddingCache
{
    private const int MaxEmbeddings = 1024;
    private const int MaxHitSets = 512;
    private static readonly TimeSpan HitTtl = TimeSpan.FromMinutes(15);

    private readonly ConcurrentDictionary<(string Model, string Query), float[]> embeddings = new();
    private readonly ConcurrentQueue<(string Model, string Query)> embeddingOrder = new();
    private readonly ConcurrentDictionary<(long Version, string Model, string Query, int K), (List<SearchHit> Hits, DateTimeOffset ExpiresAt)> hitSets = new();
    private readonly ConcurrentQueue<(long Version, string Model, string Query, int K)> hitOrder = new();
    private readonly ConcurrentDictionary<(long Version, string SourceId), SearchHit?> guideChunks = new();
    private readonly ConcurrentQueue<(long Version, string SourceId)> guideOrder = new();

    public static string Normalize(string query) =>
        string.Join(' ', query.Trim().Split((char[]?)null, StringSplitOptions.RemoveEmptyEntries))
            .ToLowerInvariant();

    public async Task<float[]> GetOrEmbedAsync(IEmbedder embedder, string query, CancellationToken ct = default)
    {
        var key = (embedder.Model, Normalize(query));
        if (embeddings.TryGetValue(key, out var cached)) return cached;
        var vector = await embedder.EmbedQueryAsync(query, ct);
        if (embeddings.TryAdd(key, vector))
        {
            embeddingOrder.Enqueue(key);
            while (embeddings.Count > MaxEmbeddings && embeddingOrder.TryDequeue(out var oldest))
                embeddings.TryRemove(oldest, out _);
        }
        return vector;
    }

    public async Task<List<SearchHit>> SearchHitsAsync(AppDbContext db, IEmbedder embedder, string query, int k,
        CancellationToken ct = default)
    {
        var version = Knowledge.CacheVersion;
        var normalized = Normalize(query);
        var now = DateTimeOffset.UtcNow;
        var key = (version, embedder.Model, normalized, k);
        if (hitSets.TryGetValue(key, out var cached) && cached.ExpiresAt > now)
            return [.. cached.Hits];

        var vector = await GetOrEmbedAsync(embedder, query, ct);
        var hits = await Knowledge.SearchAsync(db, vector, k, ct);
        if (hitSets.TryAdd(key, ([.. hits], now + HitTtl)))
        {
            hitOrder.Enqueue(key);
            while (hitSets.Count > MaxHitSets && hitOrder.TryDequeue(out var oldest))
                hitSets.TryRemove(oldest, out _);
        }
        return hits;
    }

    public async Task<SearchHit?> GetGuideHitAsync(AppDbContext db, string sourceId, CancellationToken ct = default)
    {
        var version = Knowledge.CacheVersion;
        var key = (version, sourceId);
        if (guideChunks.TryGetValue(key, out var cached)) return cached;

        var hit = await db.KnowledgeChunks.AsNoTracking()
            .Where(c => c.SourceType == "guide" && c.SourceId == sourceId)
            .Select(c => new SearchHit(c.Id, c.SourceType, c.SourceId, c.Title, c.Text, 1.0))
            .SingleOrDefaultAsync(ct);
        if (guideChunks.TryAdd(key, hit))
        {
            guideOrder.Enqueue(key);
            while (guideChunks.Count > MaxHitSets && guideOrder.TryDequeue(out var oldest))
                guideChunks.TryRemove(oldest, out _);
        }
        return hit;
    }
}

/// <summary>Retrieval for the RAG assistant: the app's own learning content, embedded and searched by cosine similarity.</summary>
public static class Knowledge
{
    private static long cacheVersion;
    public static long CacheVersion => Volatile.Read(ref cacheVersion);
    public static void BumpCacheVersion() => Interlocked.Increment(ref cacheVersion);
    public const int MaxQueryLength = 500;
    public const int MaxResults = 10;
    /// <summary>The KnowledgeChunks column sizes. An admin may save up to 64 KB, so longer chunks are cut to fit.</summary>
    public const int MaxChunkTitle = 200;
    public const int MaxChunkText = 4000;

    private record ContentWord(string Id, string Word, string Ipa, string Pos, string Meaning, string Definition,
        string[] Examples, string Level, string Topic);
    private record ContentReading(string Id, string Title, string Level, string Topic, string Text);
    private record Line(string Speaker, string Text);
    private record ContentListening(string Id, string Title, string Level, string Topic, Line[] Lines);
    private record ContentWriting(string Id, string Title, string Level, string Topic, string Genre, string Prompt,
        int MinWords, int MaxWords, string[] Checklist, string? Exam = null, string? Context = null, string? Source = null);
    private record ContentPattern(string Id, string Formula, string Meaning, string Example, string Key,
        string[] Options, string Translation);
    private record Bilingual(string Vi, string En);
    private record TenseForms(string[] Affirmative, string[] Negative, string[] Question);
    private record TenseUse(string Vi, string En, string Example);
    private record ContentGuide(string Id, string Category, Bilingual Question, Bilingual Answer, string[]? Keywords);
    private record RoadmapTask(string Skill, string Level, string Vi, string En);
    private record RoadmapStage(Bilingual Title, Bilingual Goal, RoadmapTask[] Tasks);
    private record ContentRoadmap(string Id, string From, string To, int Weeks, Bilingual Title, Bilingual Summary,
        RoadmapStage[] Stages);
    private record ContentQuiz(string Id, string Level, string Category, string Sentence, string[] Options, string Answer,
        string Explanation);
    private record RelatedWord(string Word, string Meaning, string Example);
    private record ContentRelation(string Id, string Level, string Word, string Pos, string Meaning, string Definition,
        string Example, RelatedWord[] Synonyms, RelatedWord[] Antonyms, Bilingual UsageNote);
    private record ContentSpeaking(string Id, string Title, string Level, string Topic, string Mode, string Text, string[] Cues);

    /// <summary>Grammar question categories in both languages (as in the app), so either name finds the questions.</summary>
    private static readonly Dictionary<string, string> QuizCategories = new()
    {
        ["tense"] = "Tenses (Thì động từ)", ["article"] = "Articles (Mạo từ)", ["preposition"] = "Prepositions (Giới từ)",
        ["adverb"] = "Adverbs (Trạng từ)", ["comparison"] = "Comparison (So sánh)",
        ["conditional"] = "Conditionals and wishes (Câu điều kiện và câu ước)", ["passive"] = "The passive (Câu bị động)",
        ["modal"] = "Modal verbs (Động từ khuyết thiếu)", ["verbform"] = "Verb forms, to-V and V-ing (Dạng động từ)",
        ["connector"] = "Linking words (Liên từ và từ nối)", ["relative"] = "Relative clauses (Mệnh đề quan hệ)",
        ["quantifier"] = "Quantifiers (Từ chỉ lượng)", ["pronoun"] = "Pronouns (Đại từ)",
        ["reported"] = "Reported speech (Câu tường thuật)", ["inversion"] = "Inversion (Đảo ngữ)",
    };
    private record ContentTense(string Id, Bilingual Name, TenseForms Forms, TenseUse[] Uses, string[] Signals, Bilingual Tip);

    /// <summary>
    /// Content kinds the assistant knows, with their chunk source type, lessons first: with 1,000 free embeddings
    /// a day, a first ingest spans several days. Grammar questions (with their explanations), synonym and antonym
    /// entries (with usage notes) and speaking lessons joined on 2026-11-22; dictation and translation sentences are
    /// bare practice items without anything to teach, so they stay out.
    /// </summary>
    public static readonly Dictionary<string, string> SourceTypes = new()
    {
        ["reading"] = "reading", ["listening"] = "listening", ["writing"] = "writing", ["structure"] = "grammar", ["tense"] = "grammar",
        ["word"] = "word", ["guide"] = "guide", ["roadmap"] = "roadmap",
        ["quiz"] = "quiz", ["relation"] = "relation", ["speaking"] = "speaking",
    };

    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);

    /// <summary>One chunk per visible item of a <see cref="SourceTypes"/> kind.</summary>
    public static List<ChunkSource> BuildChunks(IEnumerable<ContentItem> rows)
    {
        var order = SourceTypes.Keys.ToList();
        return rows.Where(r => !r.Hidden && order.Contains(r.Kind))
            .OrderBy(r => order.IndexOf(r.Kind)).ThenBy(r => r.Position)
            .Select(r =>
            {
                using var json = JsonDocument.Parse(r.Json);
                return ToChunk(r.Kind, json.RootElement) is { } chunk && chunk.SourceId == r.Id ? chunk : null;
            })
            .OfType<ChunkSource>().ToList();
    }

    /// <summary>The chunk for one item, or null when an admin row lacks what the text needs (the app skips it too).</summary>
    public static ChunkSource? ToChunk(string kind, JsonElement item)
    {
        try
        {
            return kind switch
            {
                "word" => Word(item.Deserialize<ContentWord>(Web)!),
                "reading" => item.Deserialize<ContentReading>(Web) is { } r
                    ? new ChunkSource("reading", r.Id, r.Title, $"Reading lesson ({r.Level}, {r.Topic}).\n{r.Text}") : null,
                "listening" => item.Deserialize<ContentListening>(Web) is { } l
                    ? new ChunkSource("listening", l.Id, l.Title,
                        $"Listening script ({l.Level}, {l.Topic}).\n" + string.Join("\n", l.Lines.Select(x => $"{x.Speaker}: {x.Text}")))
                    : null,
                "writing" => item.Deserialize<ContentWriting>(Web) is { } w
                    ? new ChunkSource("writing", w.Id, w.Title,
                        $"Writing task: {w.Genre}, {w.Level}, {w.Topic}, {w.MinWords}-{w.MaxWords} words.\n" +
                        (w.Exam is { Length: > 0 } exam ? $"{exam.ToUpperInvariant()}: {w.Context}\n{w.Source}\n" : "") +
                        $"{w.Prompt}\n" +
                        $"Checklist: {string.Join(" ", w.Checklist)}")
                    : null,
                // The tutor's guide to EnglishUp itself; both languages and other phrasings help retrieval.
                "guide" => item.Deserialize<ContentGuide>(Web) is { } g
                    ? new ChunkSource("guide", g.Id, $"{g.Question.Vi} ({g.Question.En})",
                        $"EnglishUp guide ({g.Category}). Question: {g.Question.En} / {g.Question.Vi}\n" +
                        $"Other ways to ask: {string.Join("; ", g.Keywords ?? [])}\n" +
                        $"Answer (Vietnamese): {g.Answer.Vi}\nAnswer (English): {g.Answer.En}")
                    : null,
                // A learning path with every stage's goal and tasks, so "what is in the B1 to B2 path" finds it.
                "roadmap" => item.Deserialize<ContentRoadmap>(Web) is { } m
                    ? new ChunkSource("roadmap", m.Id, $"{m.Title.Vi} ({m.From} → {m.To})",
                        $"EnglishUp learning path {m.From} to {m.To}, about {m.Weeks} weeks: {m.Title.En} ({m.Title.Vi})\n" +
                        $"{m.Summary.En} {m.Summary.Vi}\n" +
                        string.Join("\n", m.Stages.Select((s, i) =>
                            $"Stage {i + 1}: {s.Title.En} ({s.Title.Vi}). Goal: {s.Goal.En} Tasks: " +
                            string.Join(" ", s.Tasks.Select(t => $"[{t.Skill} {t.Level}] {t.En}")))))
                    : null,
                // A tense chunk carries both names, so "thì hiện tại hoàn thành" and "present perfect" both find it.
                "tense" => item.Deserialize<ContentTense>(Web) is { } t
                    ? new ChunkSource("grammar", t.Id, $"{t.Name.En} ({t.Name.Vi})",
                        $"Tense: {t.Name.En} (Vietnamese: {t.Name.Vi})\n" +
                        $"Affirmative: {string.Join("; ", t.Forms.Affirmative)}\nNegative: {string.Join("; ", t.Forms.Negative)}\n" +
                        $"Question: {string.Join("; ", t.Forms.Question)}\n" +
                        $"Uses: {string.Join(" ", t.Uses.Select(u => $"{u.En} ({u.Vi}): {u.Example}"))}\n" +
                        $"Signal words: {string.Join(", ", t.Signals)}\nTip: {t.Tip.En} ({t.Tip.Vi})")
                    : null,
                // The quiz's wrong forms are named as such, so questions like "enjoy + to-V?" find the pattern.
                "structure" => item.Deserialize<ContentPattern>(Web) is { } p
                    ? new ChunkSource("grammar", p.Id, p.Formula,
                        $"Sentence pattern: {p.Formula}\nVietnamese meaning: {p.Meaning}\n" +
                        $"Example: {p.Example} (the pattern in use: \"{p.Key}\")\nVietnamese translation: {p.Translation}\n" +
                        $"Wrong forms learners often use: {string.Join("; ", p.Options)}")
                    : null,
                // The sentence with its blank filled is the title; the wrong options and the explanation teach the point.
                "quiz" => item.Deserialize<ContentQuiz>(Web) is { Sentence.Length: > 0, Answer.Length: > 0 } q
                    ? new ChunkSource("quiz", q.Id, q.Sentence.Replace("___", q.Answer),
                        $"Grammar question ({q.Level}, {QuizCategories.GetValueOrDefault(q.Category, q.Category)}): {q.Sentence}\n" +
                        $"Right answer: {q.Answer}. Wrong options: {string.Join(", ", q.Options.Where(o => o != q.Answer))}.\n" +
                        $"Explanation (Vietnamese): {q.Explanation}")
                    : null,
                // A word with its synonym and antonym, examples and the note on when they can replace each other.
                "relation" => item.Deserialize<ContentRelation>(Web) is { Word.Length: > 0 } r
                    ? new ChunkSource("relation", r.Id, r.Word,
                        $"Synonyms and antonyms: {r.Word} ({r.Pos}, level {r.Level})\nVietnamese meaning: {r.Meaning}\n" +
                        $"Definition: {r.Definition} Example: {r.Example}\n" +
                        string.Join("\n", r.Synonyms.Select(x => $"Synonym: {x.Word} ({x.Meaning}). {x.Example}")) + "\n" +
                        string.Join("\n", r.Antonyms.Select(x => $"Antonym: {x.Word} ({x.Meaning}). {x.Example}")) + "\n" +
                        $"Usage note: {r.UsageNote.En} / {r.UsageNote.Vi}")
                    : null,
                // A speaking lesson: read aloud and shadow, or talk on a topic, with its cues.
                "speaking" => item.Deserialize<ContentSpeaking>(Web) is { Text.Length: > 0 } sp
                    ? new ChunkSource("speaking", sp.Id, sp.Title,
                        $"Speaking lesson ({sp.Level}, {sp.Topic}, {(sp.Mode == "talk" ? "topic talk" : "read aloud and shadow")}).\n" +
                        $"{sp.Text}\nCues: {string.Join(" ", sp.Cues ?? [])}")
                    : null,
                _ => null,
            } is { SourceId: not null and not "", Title: not null and not "" } chunk
                ? chunk with { Title = Cut(chunk.Title, MaxChunkTitle), Text = Cut(chunk.Text, MaxChunkText) }
                : null;
        }
        catch (Exception e) when (e is JsonException or ArgumentNullException or NullReferenceException)
        {
            return null;
        }
    }

    /// <summary>
    /// The start of a value over its limit, ending between words where it can and never inside a surrogate pair.
    /// shortcut: the tutor never sees the rest of a lesson cut this way. Split it into several chunks (which needs a
    /// part number in the unique index) if long lessons become common.
    /// </summary>
    internal static string Cut(string value, int max)
    {
        if (value.Length <= max) return value;
        var end = value.LastIndexOfAny([' ', '\n'], max);
        if (end < max / 2) end = max;
        // Half of a surrogate pair is not valid text.
        if (char.IsHighSurrogate(value[end - 1])) end--;
        return value[..end].TrimEnd();
    }

    private static ChunkSource Word(ContentWord w) => new("word", w.Id, w.Word,
        $"{w.Word} ({w.Pos}, level {w.Level}, topic {w.Topic}){(string.IsNullOrEmpty(w.Ipa) ? "" : $" {w.Ipa}")}\n" +
        $"Vietnamese meaning: {w.Meaning}\nDefinition: {w.Definition}\nExamples: {string.Join(" ", w.Examples)}");

    /// <summary>
    /// Embeds only new or changed chunks and removes ones no longer in the content, so a run cut short by a
    /// rate limit can simply be repeated. Saves after each batch to keep the progress.
    /// The free tier allows 100 embeddings a minute, so a 429 waits <paramref name="retryAfter"/> (default 61 s)
    /// and retries, up to <see cref="Gemini.MaxTries"/> in a row; the daily quota (1,000) stops at once.
    /// Without <paramref name="removeStale"/> only the given sources are embedded and nothing is removed, for adding a
    /// few new sources (an admin's documents) without listing all the others.
    /// </summary>
    public static async Task<IngestReport> IngestAsync(AppDbContext db, IEmbedder embedder, IReadOnlyList<ChunkSource> sources,
        Action<string>? log = null, int batchSize = 100, TimeSpan? retryAfter = null, int? max = null,
        string? sourceType = null, bool removeStale = true, CancellationToken ct = default)
    {
        var scopedSources = string.IsNullOrWhiteSpace(sourceType)
            ? sources
            : sources.Where(s => s.SourceType == sourceType).ToList();
        // Only what the comparison needs: the vectors (18 MB for 6,000 chunks) and texts stay in the database.
        var existing = (await ChunkKeysAsync(db, sourceType, ct))
            .GroupBy(c => (c.SourceType, c.SourceId))
            .ToDictionary(g => g.Key, g => g.First());
        var wanted = scopedSources
            .GroupBy(s => (s.SourceType, s.SourceId))
            .ToDictionary(g => g.Key, g => g.First());
        var stale = removeStale
            ? existing.Values.Where(c => !wanted.ContainsKey((c.SourceType, c.SourceId))).ToList()
            : [];
        db.KnowledgeChunks.RemoveRange(stale.Select(c => Tracked(db, c.Id) ?? Stub(c.Id)));
        await db.SaveChangesAsync(ct);

        // A source listed twice is embedded once.
        var distinct = scopedSources.DistinctBy(s => (s.SourceType, s.SourceId)).ToList();
        var todo = distinct.Where(s => !existing.TryGetValue((s.SourceType, s.SourceId), out var c)
            || c.ContentHash != s.Hash || c.EmbeddingModel != embedder.Model).ToList();
        var pending = todo.Count;
        todo = todo.Take(max ?? int.MaxValue).ToList();
        int added = 0, updated = 0;
        foreach (var batch in todo.Chunk(batchSize))
        {
            var vectors = await Gemini.WithRetryAsync(() => embedder.EmbedDocumentsAsync(batch, ct), retryAfter, log, ct);
            for (var i = 0; i < batch.Length; i++)
            {
                var source = batch[i];
                var known = existing.GetValueOrDefault((source.SourceType, source.SourceId));
                // A chunk this context already holds is changed in place; one never loaded is updated by its id.
                var chunk = known is null ? null : Tracked(db, known.Id);
                var byId = known is not null && chunk is null;
                chunk ??= new KnowledgeChunk
                {
                    SourceType = source.SourceType, SourceId = source.SourceId, Title = "", Text = "",
                    ContentHash = "", EmbeddingModel = "", Embedding = null!,
                };
                if (known is null)
                {
                    db.KnowledgeChunks.Add(chunk);
                    added++;
                }
                else updated++;
                chunk.Title = source.Title;
                chunk.Text = source.Text;
                chunk.ContentHash = source.Hash;
                chunk.EmbeddingModel = embedder.Model;
                chunk.Embedding = new Vector(vectors[i]);
                if (byId)
                {
                    chunk.Id = known!.Id;
                    db.KnowledgeChunks.Update(chunk);
                }
            }
            await db.SaveChangesAsync(ct);
            log?.Invoke($"Embedded {added + updated}/{todo.Count} chunks");
        }
        if (added > 0 || updated > 0 || stale.Count > 0) BumpCacheVersion();
        return new IngestReport(added, updated, distinct.Count - pending, stale.Count, pending - todo.Count);
    }

    /// <summary>What ingest and cleanup compare a chunk by, without its vector or text.</summary>
    public record ChunkKey(int Id, string SourceType, string SourceId, string ContentHash, string EmbeddingModel);

    public static Task<List<ChunkKey>> ChunkKeysAsync(AppDbContext db, string? sourceType = null,
        CancellationToken ct = default)
    {
        var query = db.KnowledgeChunks.AsNoTracking();
        if (!string.IsNullOrWhiteSpace(sourceType)) query = query.Where(c => c.SourceType == sourceType);
        return query.Select(c => new ChunkKey(c.Id, c.SourceType, c.SourceId, c.ContentHash, c.EmbeddingModel))
            .ToListAsync(ct);
    }

    private static KnowledgeChunk? Tracked(AppDbContext db, int id) => db.KnowledgeChunks.Local.FirstOrDefault(c => c.Id == id);

    /// <summary>A chunk known only by its id, to delete it without reading it first.</summary>
    internal static KnowledgeChunk Stub(int id) => new()
    {
        Id = id, SourceType = "", SourceId = "", Title = "", Text = "", ContentHash = "", EmbeddingModel = "", Embedding = null!,
    };

    /// <summary>
    /// Re-embeds the one item an admin just changed, so the assistant answers from it at once (one embedding call).
    /// If Gemini is unreachable the change is still saved; the next <c>ingest</c> picks it up.
    /// </summary>
    public static async Task SyncAsync(AppDbContext db, IEmbedder embedder, string kind, string id, CancellationToken ct = default)
    {
        if (!SourceTypes.TryGetValue(kind, out var type)) return;
        var rows = await db.ContentItems.AsNoTracking().Where(c => c.Kind == kind && c.Id == id).ToListAsync(ct);
        var source = BuildChunks(rows).SingleOrDefault();
        var chunk = await db.KnowledgeChunks.SingleOrDefaultAsync(c => c.SourceType == type && c.SourceId == id, ct);
        if (source is null)
        {
            if (chunk is not null) db.KnowledgeChunks.Remove(chunk);
        }
        else if (chunk?.ContentHash != source.Hash || chunk.EmbeddingModel != embedder.Model)
        {
            var vector = (await embedder.EmbedDocumentsAsync([source], ct))[0];
            if (chunk is null)
                db.KnowledgeChunks.Add(chunk = new KnowledgeChunk
                {
                    SourceType = type, SourceId = id, Title = "", Text = "", ContentHash = "", EmbeddingModel = "", Embedding = null!,
                });
            chunk.Title = source.Title;
            chunk.Text = source.Text;
            chunk.ContentHash = source.Hash;
            chunk.EmbeddingModel = embedder.Model;
            chunk.Embedding = new Vector(vector);
        }
        await db.SaveChangesAsync(ct);
        BumpCacheVersion();
    }

    /// <summary>The k chunks closest to the query by cosine similarity (1 = same direction).</summary>
    public static async Task<List<SearchHit>> SearchAsync(AppDbContext db, IEmbedder embedder, string query, int k,
        CancellationToken ct = default) =>
        await SearchAsync(db, await embedder.EmbedQueryAsync(query, ct), k, ct);

    /// <summary>The k nearest chunks to a question already embedded (uses the HNSW vector index on Postgres).</summary>
    public static async Task<List<SearchHit>> SearchAsync(AppDbContext db, float[] embedding, int k,
        CancellationToken ct = default)
    {
        var vector = new Vector(embedding);
        if (db.Database.IsNpgsql())
            return await db.KnowledgeChunks.AsNoTracking()
                .OrderBy(c => c.Embedding.CosineDistance(vector))
                .Take(k)
                .Select(c => new SearchHit(c.Id, c.SourceType, c.SourceId, c.Title, c.Text, 1 - c.Embedding.CosineDistance(vector)))
                .ToListAsync(ct);
        // shortcut: the in-memory test database cannot run pgvector SQL, so tests rank in C#; Postgres uses the HNSW index.
        var q = vector.ToArray();
        return (await db.KnowledgeChunks.AsNoTracking()
                .Select(c => new { c.Id, c.SourceType, c.SourceId, c.Title, c.Text, c.Embedding })
                .ToListAsync(ct))
            .Select(c => new SearchHit(c.Id, c.SourceType, c.SourceId, c.Title, c.Text, Cosine(q, c.Embedding.ToArray())))
            .OrderByDescending(h => h.Score).Take(k).ToList();
    }

    public static double Cosine(float[] a, float[] b)
    {
        double dot = 0, na = 0, nb = 0;
        for (var i = 0; i < a.Length; i++) { dot += a[i] * b[i]; na += a[i] * a[i]; nb += b[i] * b[i]; }
        return na == 0 || nb == 0 ? 0 : dot / Math.Sqrt(na * nb);
    }

    /// <summary>Everything the tutor should know: the library's lessons, then the documents admins added.</summary>
    public static async Task<List<ChunkSource>> SourcesAsync(AppDbContext db, ContentStore content, DocumentStore documents,
        CancellationToken ct = default) =>
        [.. BuildChunks((await content.GetCurrentAsync(db)).Rows), .. await documents.SourcesAsync(db, ct)];

    public static void MapKnowledge(this RouteGroupBuilder api)
    {
        // Admins only: every search spends one embedding call from the shared Gemini quota the tutor needs, and the
        // learner's app never calls it (the tutor searches inside /assistant/ask, under its daily question limit).
        api.MapGet("/knowledge/search", async (string? q, int? k, AppDbContext db, IEmbedder embedder, CancellationToken ct) =>
        {
            var query = q?.Trim() ?? "";
            var count = k ?? 5;
            if (query.Length is 0 or > MaxQueryLength || count is < 1 or > MaxResults)
                return Results.ValidationProblem(new Dictionary<string, string[]>
                {
                    ["q"] = [$"Enter 1–{MaxQueryLength} characters and ask for 1–{MaxResults} results."],
                });
            try
            {
                return Results.Ok(await SearchAsync(db, embedder, query, count, ct));
            }
            catch (HttpRequestException e)
            {
                return Gemini.Unavailable(e);
            }
        }).RequireAuthorization(Admin.Policy);

        var rag = api.MapGroup("/admin/rag").RequireAuthorization(Admin.Policy);
        rag.MapDocuments();

        // The RAG pages build the chunk list from the library in memory (ContentStore) and the admins' documents
        // (DocumentStore), both checked against the database, instead of reading every lesson again.
        rag.MapGet("/status", async (AppDbContext db, ContentStore store, DocumentStore documents, IEmbedder embedder,
            CancellationToken ct) =>
        {
            var sources = await SourcesAsync(db, store, documents, ct);
            var chunks = await db.KnowledgeChunks.AsNoTracking()
                .Select(c => new { c.SourceType, c.SourceId, c.ContentHash, c.EmbeddingModel })
                .ToListAsync(ct);
            var existing = chunks
                .GroupBy(c => (c.SourceType, c.SourceId))
                .ToDictionary(g => g.Key, g => g.First());
            var wanted = sources
                .GroupBy(s => (s.SourceType, s.SourceId))
                .ToDictionary(g => g.Key, g => g.First());
            var types = SourceTypes.Values.Append(Documents.SourceType)
                .Concat(chunks.Select(c => c.SourceType)).Distinct().ToList();

            var byType = types.Select(type =>
            {
                var typeSources = sources.Where(s => s.SourceType == type).ToList();
                var embedded = typeSources.Count(s => existing.TryGetValue((s.SourceType, s.SourceId), out var c)
                    && c.ContentHash == s.Hash && c.EmbeddingModel == embedder.Model);
                var pending = typeSources.Count - embedded;
                var stale = chunks.Count(c => c.SourceType == type && !wanted.ContainsKey((c.SourceType, c.SourceId)));
                return new RagSourceStatsDto(type, typeSources.Count, embedded, pending, stale);
            }).ToList();

            return Results.Ok(new RagStatusDto(
                embedder.Model,
                chunks.Count,
                sources.Count,
                byType.Sum(x => x.Embedded),
                byType.Sum(x => x.Pending),
                byType.Sum(x => x.Stale),
                byType));
        });

        rag.MapGet("/chunks", async (string? sourceType, string? q, int? page, int? pageSize, AppDbContext db,
            ContentStore store, DocumentStore documents, CancellationToken ct) =>
        {
            var size = Math.Clamp(pageSize ?? 20, 1, 50);
            var pageIndex = Math.Max(0, page ?? 0);
            var sources = (await SourcesAsync(db, store, documents, ct))
                .Select(s => (s.SourceType, s.SourceId)).ToHashSet();

            var query = db.KnowledgeChunks.AsNoTracking().AsQueryable();
            if (!string.IsNullOrWhiteSpace(sourceType))
                query = query.Where(c => c.SourceType == sourceType.Trim());
            if (!string.IsNullOrWhiteSpace(q))
            {
                var term = q.Trim().ToLowerInvariant();
                query = query.Where(c =>
                    c.Title.ToLower().Contains(term) ||
                    c.SourceId.ToLower().Contains(term) ||
                    c.Text.ToLower().Contains(term));
            }

            var total = await query.CountAsync(ct);
            var rows = await query.OrderBy(c => c.SourceType).ThenBy(c => c.SourceId)
                .Skip(pageIndex * size).Take(size)
                .Select(c => new { c.Id, c.SourceType, c.SourceId, c.Title, c.Text, c.EmbeddingModel, c.ContentHash })
                .ToListAsync(ct);

            var items = rows.Select(c => new RagChunkDto(
                c.Id, c.SourceType, c.SourceId, c.Title, c.Text, c.EmbeddingModel, c.ContentHash,
                !sources.Contains((c.SourceType, c.SourceId)))).ToList();
            return Results.Ok(new RagChunkPageDto(total, pageIndex, size, items));
        });

        rag.MapPost("/ingest", async (RagIngestRequest input, AppDbContext db, ContentStore store, DocumentStore documents,
            IEmbedder embedder, CancellationToken ct) =>
        {
            var max = Math.Clamp(input.Max ?? 100, 1, 500);
            var type = string.IsNullOrWhiteSpace(input.SourceType) ? null : input.SourceType.Trim();
            if (type is not null && !SourceTypes.ContainsValue(type) && type != Documents.SourceType)
                return Results.ValidationProblem(new Dictionary<string, string[]> { ["sourceType"] = ["Unknown RAG source type."] });
            var sources = await SourcesAsync(db, store, documents, ct);
            try
            {
                return Results.Ok(await IngestAsync(db, embedder, sources, max: max, sourceType: type, ct: ct));
            }
            catch (DailyQuotaException)
            {
                return Results.Problem("Gemini's free daily embedding quota is used up. Try again after quota reset.",
                    statusCode: StatusCodes.Status503ServiceUnavailable);
            }
            catch (HttpRequestException e)
            {
                return Gemini.Unavailable(e);
            }
        });

        rag.MapPost("/cleanup", async (AppDbContext db, ContentStore store, DocumentStore documents, CancellationToken ct) =>
        {
            var wanted = (await SourcesAsync(db, store, documents, ct))
                .Select(s => (s.SourceType, s.SourceId)).ToHashSet();
            var existing = await ChunkKeysAsync(db, ct: ct);
            var stale = existing.Where(c => !wanted.Contains((c.SourceType, c.SourceId))).ToList();
            db.KnowledgeChunks.RemoveRange(stale.Select(c => Stub(c.Id)));
            await db.SaveChangesAsync(ct);
            if (stale.Count > 0) BumpCacheVersion();
            return Results.Ok(new RagCleanupResult(stale.Count));
        });

        rag.MapDelete("/chunks/{id:int}", async (int id, AppDbContext db, CancellationToken ct) =>
        {
            var chunk = await db.KnowledgeChunks.FindAsync([id], ct);
            if (chunk is null) return Results.NotFound();
            db.KnowledgeChunks.Remove(chunk);
            await db.SaveChangesAsync(ct);
            BumpCacheVersion();
            return Results.NoContent();
        });

        rag.MapPost("/search", async (RagSearchRequest input, AppDbContext db, IEmbedder embedder, CancellationToken ct) =>
        {
            var query = input.Query?.Trim() ?? "";
            var k = input.K ?? 5;
            if (query.Length is 0 or > MaxQueryLength || k is < 1 or > MaxResults)
                return Results.ValidationProblem(new Dictionary<string, string[]>
                {
                    ["query"] = [$"Enter 1–{MaxQueryLength} characters and ask for 1–{MaxResults} results."],
                });
            try
            {
                return Results.Ok(await SearchAsync(db, embedder, query, k, ct));
            }
            catch (HttpRequestException e)
            {
                return Gemini.Unavailable(e);
            }
        });
    }
}
