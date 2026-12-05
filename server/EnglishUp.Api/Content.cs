using System.IO.Compression;
using System.Security.Claims;
using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;
using EnglishUp.Api.Data;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.Net.Http.Headers;

namespace EnglishUp.Api;

public record ContentItemDto(string Kind, string Id, JsonElement Data, bool Hidden, DateTimeOffset UpdatedAt);
public record ContentSaveRequest(JsonElement Data);
public record ContentHideRequest(bool Hidden);
/// <summary>What a seed run did; <c>Skipped</c> counts rows <c>--fill</c> left alone because the result would be invalid.</summary>
public record SeedReport(int Added, int Updated, int Unchanged, int Skipped = 0);

/// <summary>
/// Every English learning item lives in the ContentItems table: the app, the 60-second race and the RAG assistant
/// all read it from here. The JSON in src/data is only seed data for an empty database (the <c>seed</c> command) and tests.
/// Every client validates each item with the app's own schemas before use, so a bad row is skipped, never shown;
/// the server checks the envelope and the required fields.
/// </summary>
public static partial class Content
{
    private const int MaxJsonLength = 64 * 1024;

    /// <summary>The seed JSON shipped next to the API (linked from src/data).</summary>
    public static readonly string SeedFolder = Path.Combine(AppContext.BaseDirectory, "Content");

    /// <summary>Fields each kind must have; the full shape is checked by the client's Zod schemas.</summary>
    public static readonly Dictionary<string, string[]> Required = new()
    {
        ["word"] = ["word", "pos", "meaning", "definition", "examples", "level", "topic"],
        ["structure"] = ["group", "formula", "meaning", "example", "key", "options", "translation"],
        ["reading"] = ["title", "level", "topic", "text", "questions"],
        ["listening"] = ["title", "level", "topic", "lines", "questions"],
        ["dictation"] = ["text", "level", "topic"],
        ["speaking"] = ["title", "level", "topic", "mode", "text", "cues"],
        ["writing"] = ["title", "level", "topic", "genre", "prompt", "minWords", "maxWords", "checklist"],
        ["translation"] = ["level", "topic", "en", "vi"],
        ["relation"] = ["level", "word", "pos", "meaning", "definition", "example", "synonyms", "antonyms", "usageNote"],
        ["quiz"] = ["level", "category", "sentence", "options", "answer", "explanation"],
        ["roadmap"] = ["from", "to", "weeks", "title", "summary", "stages"],
        ["tense"] = ["order", "group", "level", "name", "forms", "uses", "signals", "tip", "practice"],
        ["guide"] = ["category", "question", "answer"],
    };

    /// <summary>Seed files per kind, in the order the app lists them.</summary>
    public static readonly Dictionary<string, string[]> SeedFiles = new()
    {
        ["word"] = ["vocabulary.json", "vocabulary-it.json", "vocabulary-phrasal.json", "vocabulary-collocations.json", "vocabulary-verbs.json", "vocabulary-synonyms.json", "vocabulary-vstep.json", "vocabulary-ielts-collocations.json", "vocabulary-ielts-phrasal.json"],
        ["structure"] = ["structures.json"],
        ["reading"] = ["reading.json"],
        ["listening"] = ["listening.json"],
        ["dictation"] = ["dictation.json"],
        ["speaking"] = ["speaking.json"],
        ["writing"] = ["writing.json"],
        ["translation"] = ["translations.json"],
        ["relation"] = ["wordRelations-basic.json", "wordRelations-advanced.json"],
        ["quiz"] = ["grammar-quiz.json"],
        ["roadmap"] = ["roadmaps.json"],
        ["tense"] = ["tenses.json"],
        ["guide"] = ["guides.json"],
    };

    [GeneratedRegex("^[A-Za-z0-9-]{1,64}$")]
    private static partial Regex IdPattern();

    /// <summary>The seed files as rows, numbered in file order within each kind.</summary>
    public static List<ContentItem> ReadSeed(string folder) =>
        SeedFiles.SelectMany(kind => kind.Value
            .SelectMany(file => JsonSerializer.Deserialize<List<JsonElement>>(File.ReadAllText(Path.Combine(folder, file)))!)
            .Select((item, position) => new ContentItem
            {
                Kind = kind.Key, Id = item.GetProperty("id").GetString()!, Json = item.GetRawText(), Position = position,
                UpdatedBy = "seed",
            })).ToList();

    /// <summary>
    /// Adds seed items the database lacks. Existing rows (an admin's edits) stay unless <paramref name="overwrite"/>,
    /// which puts the seed's text and order back on the items that are in the seed. <paramref name="fill"/> instead
    /// adds to each existing row only the top-level fields the seed has and the row lacks (a new field such as the
    /// listening lessons' speakers), keeping every field already there; a row the addition would make invalid (an
    /// admin renamed a speaker, say) is skipped.
    /// </summary>
    public static async Task<SeedReport> SeedAsync(AppDbContext db, string folder, DateTimeOffset now, bool overwrite = false,
        string? kind = null, bool fill = false)
    {
        var existing = await db.ContentItems.ToDictionaryAsync(c => (c.Kind, c.Id));
        int added = 0, updated = 0, unchanged = 0, skipped = 0;
        // A kind limits the run (and an overwrite) to that one kind, so admin edits elsewhere stay.
        foreach (var seed in ReadSeed(folder).Where(s => kind is null || s.Kind == kind))
        {
            if (!existing.TryGetValue((seed.Kind, seed.Id), out var row))
            {
                seed.UpdatedAt = now;
                db.ContentItems.Add(seed);
                added++;
            }
            else if (overwrite && (row.Json != seed.Json || row.Position != seed.Position))
            {
                (row.Json, row.Position, row.UpdatedAt, row.UpdatedBy) = (seed.Json, seed.Position, now, "seed");
                updated++;
            }
            else if (fill && !overwrite && WithNewFields(row.Json, seed.Json) is { } merged)
            {
                using var document = JsonDocument.Parse(merged);
                if (Validate(row.Kind, row.Id, document.RootElement).Count > 0) skipped++;
                else
                {
                    // The row keeps its author: the seed only added what the admin's version did not have yet.
                    (row.Json, row.UpdatedAt) = (merged, now);
                    updated++;
                }
            }
            else unchanged++;
        }
        await db.SaveChangesAsync();
        return new SeedReport(added, updated, unchanged, skipped);
    }

    /// <summary>The row's JSON with the seed's top-level fields it lacks added at the end, or null when it lacks none.</summary>
    private static string? WithNewFields(string rowJson, string seedJson)
    {
        if (JsonNode.Parse(rowJson) is not JsonObject row || JsonNode.Parse(seedJson) is not JsonObject seed) return null;
        var missing = seed.Where(field => !row.ContainsKey(field.Key)).ToList();
        if (missing.Count == 0) return null;
        foreach (var (key, value) in missing) row[key] = value?.DeepClone();
        return row.ToJsonString();
    }

    public static void MapContent(this IEndpointRouteBuilder api)
    {
        // Public: signed-out learners practise with the same lessons. The ETag lets browsers revalidate the whole
        // library (5.4 MB of JSON, 1.1 MB with Brotli) with a 304 instead of downloading it on every start.
        api.MapGet("/content", async (HttpContext http, AppDbContext db, ContentStore store,
            IOptions<Microsoft.AspNetCore.Http.Json.JsonOptions> json) =>
        {
            var headers = http.Response.Headers;
            headers.CacheControl = "no-cache";
            headers.Vary = HeaderNames.AcceptEncoding;
            // A returning learner's copy is usually current: that is answered from the version alone, so an API that
            // just woke up does not pull the whole library from Supabase for a 304.
            var version = await store.VersionAsync(db);
            if (IsCurrent(http.Request, version))
            {
                headers.ETag = version;
                return Results.StatusCode(StatusCodes.Status304NotModified);
            }
            // Made once per version, not per request: serializing and compressing the library on every download took
            // 1 to 5 seconds even on a laptop, and longer on the free plan's small server.
            var body = await store.GetBodyAsync(db, json.Value.SerializerOptions);
            headers.ETag = body.Version;
            var (bytes, encoding) = body.For(http.Request.GetTypedHeaders().AcceptEncoding);
            if (encoding is not null) headers.ContentEncoding = encoding;
            return Results.Bytes(bytes, "application/json; charset=utf-8");
        });

        var admin = api.MapGroup("/admin/content").RequireAuthorization(Admin.Policy);

        admin.MapPut("/{kind}/{id}", async (string kind, string id, ContentSaveRequest input, ClaimsPrincipal user,
            AppDbContext db, ContentStore store, IEmbedder embedder, ILoggerFactory logs, TimeProvider clock) =>
        {
            var errors = Validate(kind, id, input.Data);
            if (errors.Count > 0) return Results.ValidationProblem(errors);
            var row = await db.ContentItems.FindAsync(kind, id);
            if (row is null)
            {
                // New items go to the end of their kind's list.
                var last = await db.ContentItems.Where(c => c.Kind == kind).MaxAsync(c => (int?)c.Position) ?? -1;
                db.ContentItems.Add(row = new ContentItem { Kind = kind, Id = id, Json = "", Position = last + 1 });
            }
            row.Json = input.Data.GetRawText();
            row.UpdatedAt = clock.GetUtcNow();
            row.UpdatedBy = user.FindFirstValue(ClaimTypes.Name) ?? "";
            await db.SaveChangesAsync();
            store.Apply([row]);
            await ReindexAsync(db, embedder, logs, kind, id);
            return Results.Ok(ToDto(row));
        });

        admin.MapPost("/{kind}/{id}/hide", async (string kind, string id, ContentHideRequest input, ClaimsPrincipal user,
            AppDbContext db, ContentStore store, IEmbedder embedder, ILoggerFactory logs, TimeProvider clock) =>
        {
            var row = await db.ContentItems.FindAsync(kind, id);
            if (row is null) return Results.NotFound();
            row.Hidden = input.Hidden;
            row.UpdatedAt = clock.GetUtcNow();
            row.UpdatedBy = user.FindFirstValue(ClaimTypes.Name) ?? "";
            await db.SaveChangesAsync();
            store.Apply([row]);
            await ReindexAsync(db, embedder, logs, kind, id);
            return Results.Ok(ToDto(row));
        });

        admin.MapDelete("/{kind}/{id}", async (string kind, string id, AppDbContext db, ContentStore store,
            IEmbedder embedder, ILoggerFactory logs) =>
        {
            var row = await db.ContentItems.FindAsync(kind, id);
            if (row is null) return Results.NotFound();
            db.ContentItems.Remove(row);
            await db.SaveChangesAsync();
            store.Apply([], [(kind, id)]);
            await ReindexAsync(db, embedder, logs, kind, id);
            return Results.NoContent();
        });
    }

    /// <summary>Keeps the assistant's chunk in step with the change; a Gemini failure leaves it for the next ingest.</summary>
    private static async Task ReindexAsync(AppDbContext db, IEmbedder embedder, ILoggerFactory logs, string kind, string id)
    {
        try
        {
            await Knowledge.SyncAsync(db, embedder, kind, id);
        }
        catch (Exception e) when (e is HttpRequestException or InvalidOperationException or TaskCanceledException)
        {
            db.ChangeTracker.Clear();
            logs.CreateLogger("Content").LogWarning(e, "Could not re-embed {Kind}/{Id}; run ingest later", kind, id);
        }
    }

    public static Dictionary<string, string[]> Validate(string kind, string id, JsonElement data)
    {
        var errors = new Dictionary<string, string[]>();
        if (!Required.TryGetValue(kind, out var fields))
            errors["kind"] = [$"Unknown kind; use one of {string.Join(", ", Required.Keys)}."];
        if (!IdPattern().IsMatch(id)) errors["id"] = ["Ids are 1–64 letters, digits or dashes."];
        if (data.ValueKind != JsonValueKind.Object)
        {
            errors["data"] = ["The item must be a JSON object."];
            return errors;
        }
        if (data.GetRawText().Length > MaxJsonLength) errors["data"] = ["The item is larger than 64 KB."];
        if (!data.TryGetProperty("id", out var itemId) || itemId.ValueKind != JsonValueKind.String || itemId.GetString() != id)
            errors["data.id"] = ["data.id must equal the id in the address."];
        foreach (var field in fields ?? [])
            if (!data.TryGetProperty(field, out var value) || value.ValueKind is JsonValueKind.Null or JsonValueKind.Undefined
                || (value.ValueKind == JsonValueKind.String && string.IsNullOrWhiteSpace(value.GetString())))
                errors[$"data.{field}"] = ["Required."];
        // The AI grading reads these on the server, so a wrong type is refused at the save, not at a learner's grading.
        if (kind == "writing")
            foreach (var (field, problem) in Writing.TaskProblems(data))
                errors.TryAdd($"data.{field}", [problem]);
        // The app would skip a lesson that breaks these rules, so a save that breaks them is refused here.
        if (kind == "listening")
            foreach (var (field, problem) in ListeningProblems(data))
                errors.TryAdd($"data.{field}", [problem]);
        return errors;
    }

    /// <summary>
    /// A listening lesson's own rules, the same as the app's schema: each question quotes its evidence exactly from one
    /// line of the transcript (the app marks it there after the check), and the speakers, when listed, are exactly the
    /// people in the lines, each once, with a female or a male voice. Missing lines or questions are left to Required.
    /// </summary>
    public static List<(string Field, string Problem)> ListeningProblems(JsonElement data)
    {
        static string? Text(JsonElement item, string name) =>
            item.ValueKind == JsonValueKind.Object && item.TryGetProperty(name, out var value)
            && value.ValueKind == JsonValueKind.String ? value.GetString() : null;
        var problems = new List<(string, string)>();
        if (!data.TryGetProperty("lines", out var lines) || lines.ValueKind != JsonValueKind.Array) return problems;
        var texts = new List<string>();
        var spoken = new HashSet<string>(StringComparer.Ordinal);
        foreach (var line in lines.EnumerateArray())
        {
            if (Text(line, "speaker") is not { } speaker || Text(line, "text") is not { } text)
            {
                problems.Add(("lines", "Each line needs a speaker and a text."));
                return problems;
            }
            spoken.Add(speaker.Trim());
            texts.Add(text);
        }
        if (data.TryGetProperty("questions", out var questions) && questions.ValueKind == JsonValueKind.Array)
        {
            var n = 0;
            foreach (var question in questions.EnumerateArray())
            {
                var quote = Text(question, "evidence")?.Trim();
                if (string.IsNullOrEmpty(quote) || !texts.Any(t => t.Contains(quote, StringComparison.Ordinal)))
                    problems.Add(($"questions.{n}.evidence", "The evidence must be copied exactly from one line of the transcript."));
                n++;
            }
        }
        if (!data.TryGetProperty("speakers", out var speakers) || speakers.ValueKind == JsonValueKind.Null) return problems;
        const string exactly = "The speakers must be exactly the people in the lines, each listed once.";
        if (speakers.ValueKind != JsonValueKind.Array)
        {
            problems.Add(("speakers", exactly));
            return problems;
        }
        var listed = new List<string>();
        foreach (var speaker in speakers.EnumerateArray())
        {
            if (Text(speaker, "name")?.Trim() is not { Length: > 0 } name || Text(speaker, "gender") is not ("female" or "male"))
            {
                problems.Add(("speakers", "Each speaker needs a name and a female or male voice."));
                return problems;
            }
            listed.Add(name);
        }
        if (listed.Distinct().Count() != listed.Count || !spoken.SetEquals(listed)) problems.Add(("speakers", exactly));
        return problems;
    }

    /// <summary>
    /// True when If-None-Match names this version. The comparison is weak, because a proxy that compresses the body
    /// may give the browser a weak (W/) copy of the tag.
    /// </summary>
    private static bool IsCurrent(HttpRequest request, string version)
    {
        var current = new EntityTagHeaderValue(version);
        return request.GetTypedHeaders().IfNoneMatch.Any(tag => tag.Compare(current, useStrongComparison: false));
    }

    internal static ContentItemDto ToDto(ContentItem row)
    {
        using var document = JsonDocument.Parse(row.Json);
        return new(row.Kind, row.Id, document.RootElement.Clone(), row.Hidden, row.UpdatedAt);
    }
}

/// <summary>
/// The library as the /api/content response: the JSON, serialized once per version, and its Brotli and gzip forms, each
/// made the first time a client asks for it. Compressing the whole body at once also packs it far tighter than
/// compressing the response as it streams out (1.1 MB of Brotli instead of 2.2 MB for the 5.4 MB library).
/// </summary>
public sealed class ContentBody
{
    // Quality 5 of 11 packs the library to 1.13 MB in about 0.2 s; 11 would save another 0.15 MB but takes 9 s.
    private const int BrotliQuality = 5;
    private const int BrotliWindow = 22;
    private readonly Lazy<byte[]> brotli;
    private readonly Lazy<byte[]> gzip;

    public ContentBody(IReadOnlyList<ContentItem> rows, string version, byte[] json)
    {
        Rows = rows;
        Version = version;
        Json = json;
        brotli = new(() => CompressBrotli(json));
        gzip = new(() => CompressGzip(json));
    }

    /// <summary>The rows it was made from: another list means the library has changed since.</summary>
    public IReadOnlyList<ContentItem> Rows { get; }
    public string Version { get; }
    public byte[] Json { get; }
    public byte[] Brotli => brotli.Value;
    public byte[] Gzip => gzip.Value;

    /// <summary>The body for a request's Accept-Encoding: Brotli when accepted, else gzip, else the plain JSON.</summary>
    public (byte[] Bytes, string? Encoding) For(IList<StringWithQualityHeaderValue> accepted)
    {
        double Quality(string coding) => accepted
            .Where(a => a.Value.Equals(coding, StringComparison.OrdinalIgnoreCase))
            .Select(a => a.Quality ?? 1).DefaultIfEmpty(0).Max();
        var (br, gz) = (Quality("br"), Quality("gzip"));
        if (br > 0 && br >= gz) return (Brotli, "br");
        return gz > 0 ? (Gzip, "gzip") : (Json, null);
    }

    private static byte[] CompressBrotli(byte[] json)
    {
        var packed = new byte[BrotliEncoder.GetMaxCompressedLength(json.Length)];
        if (!BrotliEncoder.TryCompress(json, packed, out var written, BrotliQuality, BrotliWindow))
            throw new InvalidOperationException("Brotli could not compress the lesson library.");
        return packed[..written];
    }

    private static byte[] CompressGzip(byte[] json)
    {
        using var packed = new MemoryStream();
        using (var stream = new GZipStream(packed, CompressionLevel.Optimal, leaveOpen: true)) stream.Write(json);
        return packed.ToArray();
    }
}

/// <summary>
/// The content rows in memory, read from the database once per API process and then kept in step with each admin
/// change, so learners' app starts, race games and the RAG admin pages do not each pull the whole library (about
/// 5 MB) from Supabase, whose free plan counts every byte read out.
/// shortcut: one cache per API process; with several instances, another instance's admin change shows only
/// after that instance restarts. Upgrade to a version column checked per request if the API is scaled out.
/// </summary>
public class ContentStore
{
    private readonly object gate = new();
    private readonly SemaphoreSlim making = new(1, 1);
    private volatile Snapshot? current;
    private volatile ContentBody? body;
    private int generation;
    private record Snapshot(IReadOnlyList<ContentItem> Rows, string Version);

    /// <summary>True once the library is in memory.</summary>
    public bool Loaded => current is not null;

    /// <summary>
    /// The library's ETag: its row count and latest change, to the microsecond Postgres keeps. Without the library in
    /// memory it is two small aggregate queries, so it never needs the rows themselves.
    /// </summary>
    public async Task<string> VersionAsync(AppDbContext db) =>
        current is { } snapshot ? snapshot.Version : await DatabaseVersionAsync(db);

    private static async Task<string> DatabaseVersionAsync(AppDbContext db)
    {
        var count = await db.ContentItems.CountAsync();
        var latest = count == 0 ? null : await db.ContentItems.MaxAsync(c => (DateTimeOffset?)c.UpdatedAt);
        return Version(count, latest?.UtcTicks ?? 0);
    }

    /// <summary>
    /// The library, after checking its version against the database (two small queries), for the admin pages that
    /// must see a change made outside this API process, such as the seed command adding lessons.
    /// </summary>
    public async Task<(IReadOnlyList<ContentItem> Rows, string Version)> GetCurrentAsync(AppDbContext db)
    {
        if (current is { } snapshot && snapshot.Version == await DatabaseVersionAsync(db))
            return (snapshot.Rows, snapshot.Version);
        Invalidate();
        return await GetAsync(db);
    }

    private static string Version(int count, long ticks) => $"\"{count}-{ticks - ticks % 10}\"";

    private static Snapshot Build(List<ContentItem> rows) =>
        new(rows, Version(rows.Count, rows.Count == 0 ? 0 : rows.Max(r => r.UpdatedAt.UtcTicks)));

    public async Task<(IReadOnlyList<ContentItem> Rows, string Version)> GetAsync(AppDbContext db)
    {
        var snapshot = current;
        if (snapshot is null)
        {
            var started = Volatile.Read(ref generation);
            var rows = await db.ContentItems.AsNoTracking().OrderBy(c => c.Kind).ThenBy(c => c.Position).ThenBy(c => c.Id)
                .ToListAsync();
            snapshot = Build(rows);
            // A change saved while this read ran keeps the cache empty, so the next request reads it.
            lock (gate)
                if (generation == started) current = snapshot;
        }
        return (snapshot.Rows, snapshot.Version);
    }

    /// <summary>
    /// The library as the /api/content response, made once per version (see <see cref="ContentBody"/>). Requests that
    /// arrive while it is being made wait for it instead of each making their own.
    /// </summary>
    public async Task<ContentBody> GetBodyAsync(AppDbContext db, JsonSerializerOptions options)
    {
        var (rows, version) = await GetAsync(db);
        if (body is { } made && ReferenceEquals(made.Rows, rows)) return made;
        await making.WaitAsync();
        try
        {
            if (body is { } other && ReferenceEquals(other.Rows, rows)) return other;
            var fresh = new ContentBody(rows, version,
                JsonSerializer.SerializeToUtf8Bytes(rows.Select(Content.ToDto), options));
            body = fresh;
            return fresh;
        }
        finally
        {
            making.Release();
        }
    }

    /// <summary>
    /// Puts rows an admin just saved into the library in memory, and takes out the removed ones, instead of reading
    /// it all again. Without the library in memory there is nothing to update: the next request reads it.
    /// </summary>
    public void Apply(IEnumerable<ContentItem> saved, IEnumerable<(string Kind, string Id)>? removed = null)
    {
        lock (gate)
        {
            generation++;
            body = null;
            if (current is not { } snapshot) return;
            var changed = saved.Select(r => new ContentItem
            {
                Kind = r.Kind, Id = r.Id, Json = r.Json, Position = r.Position, Hidden = r.Hidden,
                UpdatedAt = r.UpdatedAt, UpdatedBy = r.UpdatedBy,
            }).ToList();
            var gone = changed.Select(r => (r.Kind, r.Id)).Concat(removed ?? []).ToHashSet();
            current = Build([.. snapshot.Rows.Where(r => !gone.Contains((r.Kind, r.Id))).Concat(changed)
                .OrderBy(r => r.Kind, StringComparer.Ordinal).ThenBy(r => r.Position).ThenBy(r => r.Id, StringComparer.Ordinal)]);
        }
    }

    public void Invalidate()
    {
        lock (gate)
        {
            generation++;
            current = null;
            body = null;
        }
    }
}
