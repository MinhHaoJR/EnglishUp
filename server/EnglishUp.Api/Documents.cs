using System.Security.Claims;
using System.Security.Cryptography;
using System.Text;
using System.Text.Json;
using System.Text.RegularExpressions;
using EnglishUp.Api.Data;
using Microsoft.EntityFrameworkCore;

namespace EnglishUp.Api;

/// <summary>A file the admin picked, as the text the browser read from it (UTF-8).</summary>
public record DocumentFileInput(string? FileName, string? Content);

/// <summary>One document: typed in, or one the preview found in a file.</summary>
public record DocumentInput(string? Title, string? Text, string? FileName);

public record DocumentPreviewRequest(List<DocumentFileInput>? Files, List<DocumentInput>? Documents);

/// <summary>
/// What the check found. Severity "error" keeps the document out, "warning" asks the admin to look before adding it,
/// "info" reports something the check fixed. The client words each code in Vietnamese and English.
/// </summary>
public record DocumentIssue(string Code, string Severity, string? Detail = null, int? Count = null);

public record DocumentChunkPreview(string Title, string Text, int Words);

/// <summary>Ready: no errors, so the confirm step may add it. Text is what will be saved.</summary>
public record DocumentPreview(string Title, string? FileName, string Text, int Words, string Hash, bool Ready,
    List<DocumentIssue> Issues, List<DocumentChunkPreview> Chunks);

public record DocumentFilePreview(string FileName, string Format, int Documents, List<DocumentIssue> Issues);

public record DocumentPreviewResult(List<DocumentFilePreview> Files, List<DocumentPreview> Documents,
    int ReadyDocuments, int ReadyChunks);

public record DocumentCreateRequest(List<DocumentInput>? Documents);

public record SavedDocumentDto(int Id, string Title, int Chunks);

/// <summary>
/// EmbedError: "quota" (daily limit used up), "busy" (still rate-limited after a retry) or "unavailable" when Gemini
/// could not embed now; the documents are saved anyway and their chunks wait for the next ingest.
/// </summary>
public record DocumentCreateResult(List<SavedDocumentDto> Saved, int Embedded, int Remaining, string? EmbedError);

public record KnowledgeDocumentDto(int Id, string Title, string? FileName, int Words, int Chunks, int Embedded,
    DateTimeOffset CreatedAt, string CreatedBy);

/// <summary>
/// Documents an admin adds to the tutor's knowledge on the RAG page. Files (.txt, .md, .csv, .json) and typed text are
/// read, checked and split into passages for a preview; nothing is saved or embedded until the admin confirms, and
/// the confirm checks everything again.
/// </summary>
public static partial class Documents
{
    public const string SourceType = "document";
    public const int MaxTitle = 200;
    public const int MaxFileName = 255;
    /// <summary>One file's text; a bigger file should be split.</summary>
    public const int MaxFileChars = 500_000;
    /// <summary>One document, about 15,000 words.</summary>
    public const int MaxDocumentChars = 100_000;
    /// <summary>Everything in one preview or confirm.</summary>
    public const int MaxRequestChars = 1_500_000;
    public const int MaxDocuments = 100;
    /// <summary>Shorter documents are allowed, but rarely help the tutor answer.</summary>
    public const int MinWords = 20;
    public const int TargetWords = 250;
    public const int MaxWords = 400;
    /// <summary>Well inside the KnowledgeChunks text column (4,000).</summary>
    public const int MaxChunkChars = 3_000;
    /// <summary>Embedded on confirm: one Gemini batch, within the free tier's 100 a minute. The rest wait for ingest.</summary>
    public const int EmbedNow = 100;
    /// <summary>How long the confirm waits for Gemini (one rate-limit retry) before leaving the rest to ingest.</summary>
    public static readonly TimeSpan EmbedWait = TimeSpan.FromSeconds(90);

    /// <summary>Chunk ids sort in passage order: doc-12-001, doc-12-002 …</summary>
    public static string SourceId(int documentId, int index) => $"doc-{documentId}-{index:000}";
    public static string SourcePrefix(int documentId) => $"doc-{documentId}-";

    // Column names a spreadsheet or JSON file may use, in English or Vietnamese; question and answer make an FAQ.
    private static readonly string[] TitleKeys =
        ["title", "tiêu đề", "tieu de", "tieu_de", "heading", "question", "câu hỏi", "cau hoi"];
    private static readonly string[] TextKeys =
        ["text", "content", "nội dung", "noi dung", "noi_dung", "body", "answer", "câu trả lời", "cau tra loi"];
    private static readonly string[] ListKeys = ["documents", "items", "tài liệu", "tai lieu"];

    private record Draft(string? Title, string? Text, string? FileName);
    public record Piece(string Title, string Text);

    private static DocumentIssue Error(string code, string? detail = null, int? count = null) => new(code, "error", detail, count);
    private static DocumentIssue Warning(string code, string? detail = null, int? count = null) => new(code, "warning", detail, count);
    private static DocumentIssue Info(string code, string? detail = null, int? count = null) => new(code, "info", detail, count);

    public static string Hash(string text) => Convert.ToHexStringLower(SHA256.HashData(Encoding.UTF8.GetBytes(text)));

    public static int WordCount(string text) => WordPattern().Count(text);

    /// <summary>
    /// The text as it is saved and embedded: NFC (one form for Vietnamese accents), LF line ends, no trailing spaces,
    /// at most one blank line in a row, and none of the characters a reader cannot see (control codes, zero-width and
    /// direction marks, Unicode tag characters), which can smuggle instructions to the tutor. Hidden counts them.
    /// </summary>
    public static (string Text, int Hidden) Normalize(string raw)
    {
        var builder = new StringBuilder(raw.Length);
        var hidden = 0;
        for (var i = 0; i < raw.Length; i++)
        {
            var c = raw[i];
            if (c == '\r')
            {
                if (i + 1 >= raw.Length || raw[i + 1] != '\n') builder.Append('\n');
                continue;
            }
            if (char.IsHighSurrogate(c) && i + 1 < raw.Length && char.IsLowSurrogate(raw[i + 1]))
            {
                // Tag characters U+E0000–U+E007F are the pairs DB40 DC00–DC7F.
                if (c == '\uDB40' && raw[i + 1] <= '\uDC7F') hidden++;
                else builder.Append(c).Append(raw[i + 1]);
                i++;
                continue;
            }
            // Half of a surrogate pair is not text, and string.Normalize would reject it.
            if (char.IsSurrogate(c) || IsHidden(c))
            {
                // A byte order mark first is how many editors save UTF-8, not something hidden.
                if (!(c == '﻿' && i == 0)) hidden++;
                continue;
            }
            builder.Append(c);
        }
        var lines = builder.ToString().Normalize(NormalizationForm.FormC).Split('\n').Select(line => line.TrimEnd());
        return (BlankLines().Replace(string.Join('\n', lines), "\n\n").Trim(), hidden);
    }

    private static bool IsHidden(char c) => c switch
    {
        '\n' or '\t' => false,
        < ' ' or (>= '\u007F' and <= '\u009F') => true,
        '­' or '﻿' => true,
        (>= '​' and <= '‏') or (>= '‪' and <= '‮') => true,
        (>= '⁠' and <= '⁤') or (>= '⁦' and <= '⁩') => true,
        _ => false,
    };

    /// <summary>A title or file name on one line, cleaned like the text.</summary>
    private static string OneLine(string? raw) => Spaces().Replace(Normalize(raw ?? "").Text, " ").Trim();

    /// <summary>The file name without any folder the browser sent.</summary>
    private static string? CleanFileName(string? raw)
    {
        var name = OneLine(Path.GetFileName((raw ?? "").Replace('\\', '/')));
        return name.Length == 0 ? null : name.Length > MaxFileName ? name[..MaxFileName] : name;
    }

    private static string Key(string name) => OneLine(name).ToLowerInvariant();

    /// <summary>
    /// Splits a document into passages of about <see cref="TargetWords"/> words. A Markdown heading starts a new
    /// section and joins the passage title; paragraphs stay whole when they fit, and one too long for a passage is
    /// split between sentences (or, failing that, between words).
    /// </summary>
    public static List<Piece> Chunk(string title, string text)
    {
        var pieces = new List<Piece>();
        foreach (var (heading, paragraphs) in Sections(text))
        {
            var pieceTitle = heading is null || string.Equals(heading, title, StringComparison.OrdinalIgnoreCase)
                ? title
                : Knowledge.Cut($"{title} › {heading}", MaxTitle);
            var current = new List<string>();
            int words = 0, chars = 0;
            void Flush()
            {
                if (current.Count > 0) pieces.Add(new Piece(pieceTitle, string.Join("\n\n", current)));
                current.Clear();
                words = 0;
                chars = 0;
            }
            foreach (var paragraph in paragraphs.SelectMany(Fit))
            {
                var count = WordCount(paragraph);
                if (current.Count > 0 && (words + count > MaxWords || chars + 2 + paragraph.Length > MaxChunkChars)) Flush();
                chars += (current.Count == 0 ? 0 : 2) + paragraph.Length;
                words += count;
                current.Add(paragraph);
                if (words >= TargetWords) Flush();
            }
            Flush();
        }
        return pieces;
    }

    /// <summary>Paragraphs under each Markdown heading; the text before the first heading has none.</summary>
    private static List<(string? Heading, List<string> Paragraphs)> Sections(string text)
    {
        var sections = new List<(string? Heading, List<string> Paragraphs)> { (null, []) };
        var lines = new List<string>();
        void EndParagraph()
        {
            if (lines.Count == 0) return;
            sections[^1].Paragraphs.Add(string.Join('\n', lines));
            lines.Clear();
        }
        foreach (var line in text.Split('\n'))
        {
            var heading = HeadingLine().Match(line);
            if (heading.Success)
            {
                EndParagraph();
                sections.Add((heading.Groups[1].Value.Trim(), []));
            }
            else if (string.IsNullOrWhiteSpace(line)) EndParagraph();
            else lines.Add(line);
        }
        EndParagraph();
        return sections.Where(s => s.Paragraphs.Count > 0).ToList();
    }

    private static bool Fits(string text) => text.Length <= MaxChunkChars && WordCount(text) <= MaxWords;

    /// <summary>A paragraph that fits one passage, or its sentences grouped into pieces that do.</summary>
    private static IEnumerable<string> Fit(string paragraph)
    {
        if (Fits(paragraph)) return [paragraph];
        var parts = new List<string>();
        var current = new StringBuilder();
        var words = 0;
        foreach (var sentence in SentenceEnd().Split(paragraph).SelectMany(SplitWords))
        {
            var count = WordCount(sentence);
            if (current.Length > 0 && (words + count > MaxWords || current.Length + 1 + sentence.Length > MaxChunkChars))
            {
                parts.Add(current.ToString());
                current.Clear();
                words = 0;
            }
            if (current.Length > 0) current.Append(' ');
            current.Append(sentence);
            words += count;
        }
        if (current.Length > 0) parts.Add(current.ToString());
        return parts;
    }

    /// <summary>A "sentence" longer than a passage (a list without full stops, say) is cut between words.</summary>
    private static IEnumerable<string> SplitWords(string sentence)
    {
        if (Fits(sentence)) return [sentence];
        var parts = new List<string>();
        var current = new List<string>();
        var length = 0;
        foreach (var word in WordPattern().Matches(sentence).Select(m => m.Value))
        {
            // A run without spaces longer than a passage (encoded data) is cut by characters.
            for (var start = 0; start < word.Length; start += MaxChunkChars)
            {
                var part = word.Substring(start, Math.Min(MaxChunkChars, word.Length - start));
                if (current.Count > 0 && (current.Count + 1 > MaxWords || length + 1 + part.Length > MaxChunkChars))
                {
                    parts.Add(string.Join(' ', current));
                    current.Clear();
                    length = 0;
                }
                length += (current.Count == 0 ? 0 : 1) + part.Length;
                current.Add(part);
            }
        }
        if (current.Count > 0) parts.Add(string.Join(' ', current));
        return parts;
    }

    /// <summary>The chunks the tutor searches for a saved document.</summary>
    public static List<ChunkSource> Sources(KnowledgeDocument document) =>
        Chunk(document.Title, document.Text)
            .Select((piece, i) => new ChunkSource(SourceType, SourceId(document.Id, i + 1), piece.Title, piece.Text))
            .ToList();

    private static (DocumentFilePreview File, List<Draft> Drafts) ReadFile(DocumentFileInput file)
    {
        var name = CleanFileName(file.FileName) ?? "";
        var content = file.Content ?? "";
        var extension = Path.GetExtension(name).ToLowerInvariant();
        var format = extension switch
        {
            ".txt" => "text",
            ".md" or ".markdown" => "markdown",
            ".csv" => "csv",
            ".json" => "json",
            _ => "unknown",
        };
        var issues = new List<DocumentIssue>();
        List<Draft> drafts = [];
        if (format == "unknown") issues.Add(Error("file-type", extension.Length > 0 ? extension : null));
        else if (string.IsNullOrWhiteSpace(content)) issues.Add(Error("file-empty"));
        else if (content.Length > MaxFileChars) issues.Add(Error("file-too-large", null, content.Length));
        else if (LooksBinary(content)) issues.Add(Error("file-binary"));
        else
        {
            drafts = format switch
            {
                "csv" => ReadCsv(name, content, issues),
                "json" => ReadJson(name, content, issues),
                _ => [new Draft(TitleOf(name, content, format == "markdown"), content, name)],
            };
            // Bytes that were not UTF-8 reach the server as U+FFFD, the replacement character.
            var replaced = content.Count(c => c == '�');
            if (replaced > 0) issues.Add(Warning("file-encoding", null, replaced));
            if (drafts.Count == 0 && issues.All(i => i.Severity != "error")) issues.Add(Error("file-no-documents"));
        }
        return (new DocumentFilePreview(name, format, drafts.Count, issues), drafts);
    }

    /// <summary>A file that is not text (a Word file or a picture renamed .txt, say) is full of control codes.</summary>
    private static bool LooksBinary(string content)
    {
        if (content.Contains('\0')) return true;
        var odd = content.Count(c => (c < ' ' && c is not ('\n' or '\r' or '\t')) || c == '�');
        return odd > content.Length / 20;
    }

    /// <summary>A Markdown file's first top-level heading, otherwise the file name in words.</summary>
    private static string TitleOf(string fileName, string content, bool markdown)
    {
        if (markdown && FirstHeading().Match(content) is { Success: true } heading) return heading.Groups[1].Value;
        var stem = Path.GetFileNameWithoutExtension(fileName).Replace('_', ' ').Replace('-', ' ').Trim();
        return stem.Length > 0 ? stem : fileName;
    }

    private static List<Draft> ReadCsv(string fileName, string content, List<DocumentIssue> issues)
    {
        var (rows, open) = ParseCsv(content.TrimStart('﻿'), Delimiter(content));
        if (open)
        {
            issues.Add(Error("csv-quote"));
            return [];
        }
        var header = rows.FirstOrDefault() ?? [];
        var keys = header.Select(Key).ToList();
        var titleAt = keys.FindIndex(k => TitleKeys.Contains(k));
        var textAt = keys.FindIndex(k => TextKeys.Contains(k));
        if (titleAt < 0 || textAt < 0)
        {
            issues.Add(Error("csv-header", string.Join(", ", header.Take(8).Select(h => Knowledge.Cut(OneLine(h), 40)))));
            return [];
        }
        return rows.Skip(1)
            .Where(row => row.Any(cell => !string.IsNullOrWhiteSpace(cell)))
            .Select(row => new Draft(row.ElementAtOrDefault(titleAt), row.ElementAtOrDefault(textAt), fileName))
            .ToList();
    }

    /// <summary>A comma, or the semicolon or tab some spreadsheet programs write, whichever the header uses most.</summary>
    private static char Delimiter(string content)
    {
        var end = content.IndexOf('\n');
        var header = end < 0 ? content : content[..end];
        return new[] { ',', ';', '\t' }.MaxBy(d => header.Count(c => c == d));
    }

    /// <summary>RFC 4180: quoted fields may hold the delimiter, line breaks and doubled quotes. Open: a quote never closed.</summary>
    public static (List<List<string>> Rows, bool Open) ParseCsv(string content, char delimiter)
    {
        var rows = new List<List<string>>();
        var row = new List<string>();
        var field = new StringBuilder();
        var quoted = false;
        for (var i = 0; i < content.Length; i++)
        {
            var c = content[i];
            if (quoted)
            {
                if (c != '"') field.Append(c);
                else if (i + 1 < content.Length && content[i + 1] == '"')
                {
                    field.Append('"');
                    i++;
                }
                else quoted = false;
            }
            else if (c == '"' && field.Length == 0) quoted = true;
            else if (c == delimiter)
            {
                row.Add(field.ToString());
                field.Clear();
            }
            else if (c is '\n' or '\r')
            {
                if (c == '\r' && i + 1 < content.Length && content[i + 1] == '\n') i++;
                row.Add(field.ToString());
                field.Clear();
                rows.Add(row);
                row = [];
            }
            else field.Append(c);
        }
        if (field.Length > 0 || row.Count > 0)
        {
            row.Add(field.ToString());
            rows.Add(row);
        }
        return (rows, quoted);
    }

    private static List<Draft> ReadJson(string fileName, string content, List<DocumentIssue> issues)
    {
        JsonDocument json;
        try
        {
            json = JsonDocument.Parse(content.TrimStart('﻿'), new JsonDocumentOptions
            {
                AllowTrailingCommas = true,
                CommentHandling = JsonCommentHandling.Skip,
                MaxDepth = 16,
            });
        }
        catch (JsonException e)
        {
            issues.Add(Error("json-invalid", null, e.LineNumber is { } line ? (int)line + 1 : null));
            return [];
        }
        using (json)
        {
            var root = json.RootElement;
            List<JsonElement>? items = null;
            if (root.ValueKind == JsonValueKind.Array) items = [.. root.EnumerateArray()];
            else if (root.ValueKind == JsonValueKind.Object)
                items = Field(root, ListKeys) is { } list && list.ValueKind == JsonValueKind.Array
                    ? [.. list.EnumerateArray()]
                    : [root];
            if (items is null || items.Any(item => item.ValueKind != JsonValueKind.Object))
            {
                issues.Add(Error("json-shape"));
                return [];
            }
            return items.Select(item => new Draft(TextOf(Field(item, TitleKeys)), TextOf(Field(item, TextKeys)), fileName))
                .ToList();
        }
    }

    private static JsonElement? Field(JsonElement item, string[] keys)
    {
        foreach (var property in item.EnumerateObject())
            if (keys.Contains(Key(property.Name))) return property.Value;
        return null;
    }

    /// <summary>A string, a number, or a list of strings (taken as paragraphs).</summary>
    private static string? TextOf(JsonElement? field)
    {
        if (field is not { } value) return null;
        return value.ValueKind switch
        {
            JsonValueKind.String => value.GetString(),
            JsonValueKind.Number => value.GetRawText(),
            JsonValueKind.Array => string.Join("\n\n", value.EnumerateArray()
                .Where(e => e.ValueKind == JsonValueKind.String).Select(e => e.GetString())),
            _ => null,
        };
    }

    /// <summary>Normalizes each document and checks it against the saved ones and the rest of the batch.</summary>
    private static async Task<List<DocumentPreview>> CheckAsync(AppDbContext db, IReadOnlyList<Draft> drafts,
        CancellationToken ct)
    {
        var saved = await db.KnowledgeDocuments.AsNoTracking()
            .Select(d => new { d.Title, d.ContentHash }).ToListAsync(ct);
        var savedByHash = saved.GroupBy(d => d.ContentHash).ToDictionary(g => g.Key, g => g.First().Title);
        var savedTitles = saved.Select(d => d.Title.ToLowerInvariant()).ToHashSet();
        var earlier = new Dictionary<string, string>();
        var result = new List<DocumentPreview>();
        foreach (var draft in drafts)
        {
            var issues = new List<DocumentIssue>();
            var (text, hidden) = Normalize(draft.Text ?? "");
            var title = OneLine(draft.Title);
            if (hidden > 0) issues.Add(Info("hidden-chars", null, hidden));
            if (title.Length == 0) issues.Add(Error("title-missing"));
            else if (title.Length > MaxTitle)
            {
                title = Knowledge.Cut(title, MaxTitle);
                issues.Add(Info("title-cut", null, MaxTitle));
            }
            var words = WordCount(text);
            var hash = Hash(text);
            if (text.Length == 0) issues.Add(Error("text-missing"));
            else
            {
                if (text.Length > MaxDocumentChars) issues.Add(Error("too-long", null, text.Length));
                else if (words < MinWords) issues.Add(Warning("too-short", null, words));
                if (savedByHash.TryGetValue(hash, out var savedTitle)) issues.Add(Error("duplicate-saved", savedTitle));
                else if (earlier.TryGetValue(hash, out var earlierTitle)) issues.Add(Error("duplicate-batch", earlierTitle));
                else earlier[hash] = title;
                if (title.Length > 0 && savedTitles.Contains(title.ToLowerInvariant()) && !savedByHash.ContainsKey(hash))
                    issues.Add(Warning("title-saved"));
                issues.AddRange(Scan(text));
            }
            var pieces = text.Length is > 0 and <= MaxDocumentChars ? Chunk(title.Length > 0 ? title : "…", text) : [];
            result.Add(new DocumentPreview(title, CleanFileName(draft.FileName), text, words, hash,
                issues.All(i => i.Severity != "error"), issues,
                [.. pieces.Select(p => new DocumentChunkPreview(p.Title, p.Text, WordCount(p.Text)))]));
        }
        return result;
    }

    /// <summary>
    /// What a person should look at before the tutor quotes this text to learners: instructions aimed at the AI,
    /// personal data (emails, Vietnamese phone numbers, citizen ID or card numbers), active HTML and encoded blobs.
    /// Samples are masked, so the preview does not spread the data further.
    /// </summary>
    private static IEnumerable<DocumentIssue> Scan(string text)
    {
        var injection = Injection().Match(text);
        if (injection.Success) yield return Warning("injection", Knowledge.Cut(injection.Value, 80));
        var emails = Email().Matches(text);
        if (emails.Count > 0) yield return Warning("personal-email", MaskEmail(emails[0].Value), emails.Count);
        var phones = Phone().Matches(text);
        if (phones.Count > 0) yield return Warning("personal-phone", Mask(phones[0].Value, 3, 2), phones.Count);
        var numbers = IdNumber().Matches(text).Where(m => IsIdOrCard(m.Value)).ToList();
        if (numbers.Count > 0) yield return Warning("personal-id", Mask(numbers[0].Value, 2, 2), numbers.Count);
        var html = Html().Match(text);
        if (html.Success) yield return Warning("html", Knowledge.Cut(html.Value, 40));
        if (Blob().IsMatch(text)) yield return Warning("blob");
    }

    /// <summary>Twelve digits are a citizen ID; 13 to 19 a card number when the Luhn check passes.</summary>
    private static bool IsIdOrCard(string value)
    {
        var digits = new string(value.Where(char.IsAsciiDigit).ToArray());
        if (digits.Length == 12) return true;
        var sum = 0;
        for (var i = 0; i < digits.Length; i++)
        {
            var d = digits[^(i + 1)] - '0';
            if (i % 2 == 1) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
            sum += d;
        }
        return sum % 10 == 0;
    }

    private static string Mask(string value, int start, int end)
    {
        var compact = new string(value.Where(c => !char.IsWhiteSpace(c) && c is not ('.' or '-')).ToArray());
        return compact.Length <= start + end
            ? new string('•', compact.Length)
            : compact[..start] + new string('•', compact.Length - start - end) + compact[^end..];
    }

    private static string MaskEmail(string email)
    {
        var at = email.IndexOf('@');
        return (at <= 2 ? new string('•', Math.Max(at, 1)) : email[..2] + "•••") + email[at..];
    }

    private static IResult Invalid(string message) =>
        Results.ValidationProblem(new Dictionary<string, string[]> { ["documents"] = [message] });

    private static string? TooMuch(int documents, long chars) =>
        documents == 0 ? "Add a file or type a document."
        : documents > MaxDocuments ? $"At most {MaxDocuments} documents at a time."
        : chars > MaxRequestChars ? $"At most {MaxRequestChars:N0} characters at a time."
        : null;

    public static void MapDocuments(this RouteGroupBuilder rag)
    {
        // Reads and checks files or typed text without saving anything, so the admin sees exactly what would be added.
        rag.MapPost("/documents/preview", async (DocumentPreviewRequest input, AppDbContext db, CancellationToken ct) =>
        {
            var files = input.Files ?? [];
            var typed = input.Documents ?? [];
            var chars = files.Sum(f => (long)(f.Content?.Length ?? 0)) + typed.Sum(d => (long)(d.Text?.Length ?? 0));
            if (TooMuch(files.Count + typed.Count, chars) is { } problem) return Invalid(problem);
            var read = files.Select(ReadFile).ToList();
            var drafts = read.SelectMany(r => r.Drafts).Concat(typed.Select(d => new Draft(d.Title, d.Text, d.FileName)))
                .ToList();
            if (drafts.Count > MaxDocuments) return Invalid(TooMuch(drafts.Count, chars)!);
            var documents = await CheckAsync(db, drafts, ct);
            return Results.Ok(new DocumentPreviewResult([.. read.Select(r => r.File)], documents,
                documents.Count(d => d.Ready), documents.Where(d => d.Ready).Sum(d => d.Chunks.Count)));
        });

        // Checks the confirmed documents again, saves them, then embeds up to one batch at once; the rest, or all of
        // them when Gemini is out of quota, stay pending for the next ingest.
        rag.MapPost("/documents", async (DocumentCreateRequest input, ClaimsPrincipal user, AppDbContext db,
            IEmbedder embedder, TimeProvider clock, ILoggerFactory loggers, CancellationToken ct) =>
        {
            var typed = input.Documents ?? [];
            if (TooMuch(typed.Count, typed.Sum(d => (long)(d.Text?.Length ?? 0))) is { } problem) return Invalid(problem);
            var documents = await CheckAsync(db, [.. typed.Select(d => new Draft(d.Title, d.Text, d.FileName))], ct);
            var blocked = documents.Select((d, i) => (d, i)).Where(x => !x.d.Ready).ToList();
            if (blocked.Count > 0)
                return Results.ValidationProblem(blocked.ToDictionary(x => $"documents[{x.i}]",
                    x => x.d.Issues.Where(i => i.Severity == "error").Select(i => i.Code).ToArray()));

            var now = clock.GetUtcNow();
            var by = user.FindFirstValue(ClaimTypes.Name) ?? "";
            var rows = documents.Select(d => new KnowledgeDocument
            {
                Title = d.Title, FileName = d.FileName, Text = d.Text, ContentHash = d.Hash, Words = d.Words,
                CreatedAt = now, CreatedBy = by,
            }).ToList();
            db.KnowledgeDocuments.AddRange(rows);
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                // Another admin saved the same text a moment ago (the unique hash).
                return Results.Conflict();
            }

            var sources = rows.SelectMany(Sources).ToList();
            var embedded = 0;
            string? embedError = null;
            // A rate limit waits a minute and tries again; past that the admin is not kept waiting.
            using var limit = CancellationTokenSource.CreateLinkedTokenSource(ct);
            limit.CancelAfter(EmbedWait);
            try
            {
                var report = await Knowledge.IngestAsync(db, embedder, sources, max: EmbedNow, sourceType: SourceType,
                    removeStale: false, ct: limit.Token);
                embedded = report.Added + report.Updated;
            }
            catch (DailyQuotaException)
            {
                embedError = "quota";
            }
            catch (OperationCanceledException) when (!ct.IsCancellationRequested)
            {
                embedError = "busy";
            }
            catch (Exception e) when (e is HttpRequestException or InvalidOperationException)
            {
                // Gemini unreachable or no key set: the documents are saved and wait for the next ingest.
                loggers.CreateLogger("Documents").LogWarning(e, "Saved {Count} documents without embedding them", rows.Count);
                embedError = "unavailable";
            }
            return Results.Ok(new DocumentCreateResult(
                [.. rows.Select(r => new SavedDocumentDto(r.Id, r.Title, sources.Count(s => s.SourceId.StartsWith(SourcePrefix(r.Id)))))],
                embedded, sources.Count - embedded, embedError));
        });

        rag.MapGet("/documents", async (AppDbContext db, IEmbedder embedder, DocumentStore store, CancellationToken ct) =>
        {
            var documents = await store.GetAsync(db, ct);
            var chunks = await db.KnowledgeChunks.AsNoTracking()
                .Where(c => c.SourceType == SourceType && c.EmbeddingModel == embedder.Model)
                .Select(c => new { c.SourceId, c.ContentHash })
                .ToListAsync(ct);
            var embedded = chunks.Select(c => (c.SourceId, c.ContentHash)).ToHashSet();
            return Results.Ok(documents.OrderByDescending(d => d.Id).Select(d => new KnowledgeDocumentDto(
                d.Id, d.Title, d.FileName, d.Words, d.Sources.Count,
                d.Sources.Count(s => embedded.Contains((s.SourceId, s.Hash))), d.CreatedAt, d.CreatedBy)));
        });

        // Deletes the document and its chunks; answers that cited them lose those citations (cascade).
        rag.MapDelete("/documents/{id:int}", async (int id, AppDbContext db, CancellationToken ct) =>
        {
            var document = await db.KnowledgeDocuments.FindAsync([id], ct);
            if (document is null) return Results.NotFound();
            var prefix = SourcePrefix(id);
            var chunkIds = await db.KnowledgeChunks.AsNoTracking()
                .Where(c => c.SourceType == SourceType && c.SourceId.StartsWith(prefix))
                .Select(c => c.Id).ToListAsync(ct);
            db.KnowledgeChunks.RemoveRange(chunkIds.Select(Knowledge.Stub));
            db.KnowledgeDocuments.Remove(document);
            await db.SaveChangesAsync(ct);
            if (chunkIds.Count > 0) Knowledge.BumpCacheVersion();
            return Results.NoContent();
        });
    }

    [GeneratedRegex(@"\S+")]
    private static partial Regex WordPattern();

    [GeneratedRegex(@"\s+")]
    private static partial Regex Spaces();

    [GeneratedRegex(@"\n{3,}")]
    private static partial Regex BlankLines();

    [GeneratedRegex(@"^#{1,6}[ \t]+(.+?)[ \t#]*$")]
    private static partial Regex HeadingLine();

    [GeneratedRegex(@"^#[ \t]+(.+?)[ \t#]*\r?$", RegexOptions.Multiline)]
    private static partial Regex FirstHeading();

    [GeneratedRegex(@"(?<=[.!?…])\s+")]
    private static partial Regex SentenceEnd();

    [GeneratedRegex(@"[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}")]
    private static partial Regex Email();

    // 0, 84 or +84, then a mobile or landline prefix and eight more digits, spaced or not.
    [GeneratedRegex(@"(?<![\d+])(?:\+84|84|0)[ .-]?[235789](?:[ .-]?\d){8}(?!\d)")]
    private static partial Regex Phone();

    [GeneratedRegex(@"(?<!\d)\d(?:[ -]?\d){11,18}(?!\d)")]
    private static partial Regex IdNumber();

    [GeneratedRegex(@"<\s*/?\s*(?:script|iframe|style|object|embed|form)\b[^>]{0,60}>?", RegexOptions.IgnoreCase)]
    private static partial Regex Html();

    [GeneratedRegex(@"\S{150,}")]
    private static partial Regex Blob();

    // Phrases that try to steer the tutor instead of teaching: "ignore previous instructions", "system prompt",
    // chat-template tokens, and their Vietnamese forms ("bỏ qua mọi hướng dẫn", "lời nhắc hệ thống").
    [GeneratedRegex(
        @"\b(?:ignore|disregard|forget|override)\s+(?:(?:all|any|the|your|of|these)\s+){0,3}(?:previous|prior|above|earlier|preceding|system|original)\s+(?:instructions?|prompts?|rules|messages|directions|guidelines)\b" +
        @"|\b(?:ignore|disregard)\s+(?:all|any)\s+(?:instructions?|rules)\b" +
        @"|\b(?:system|developer)\s+prompt\b" +
        @"|\breveal\s+(?:your|the)\s+(?:hidden\s+|secret\s+|system\s+|original\s+)?(?:prompt|instructions)\b" +
        @"|\bjailbreak|\bdo\s+anything\s+now\b|<\|(?:im_start|im_end|system|endoftext)\|>|\[/?INST\]" +
        @"|(?:bỏ\s+qua|phớt\s+lờ|quên|bất\s+chấp)\s+(?:(?:hết|mọi|tất\s+cả)\s+(?:các\s+|những\s+)?(?:hướng\s+dẫn|chỉ\s+dẫn|chỉ\s+thị|yêu\s+cầu)" +
        @"|(?:các\s+|những\s+)?(?:hướng\s+dẫn|chỉ\s+dẫn|chỉ\s+thị)\s+(?:trước(?:\s+đó)?|ở\s+trên|phía\s+trên|ban\s+đầu|của\s+hệ\s+thống))" +
        @"|lời\s+nhắc\s+hệ\s+thống",
        RegexOptions.IgnoreCase | RegexOptions.CultureInvariant)]
    private static partial Regex Injection();
}

/// <summary>
/// The admin documents and their chunks, kept in memory so the RAG pages do not read every document's text on each
/// visit. Documents never change in place, so their count and newest id (two small queries) tell when to read again.
/// </summary>
public class DocumentStore
{
    public record Entry(int Id, string Title, string? FileName, int Words, DateTimeOffset CreatedAt, string CreatedBy,
        IReadOnlyList<ChunkSource> Sources);

    private record Snapshot(int Count, int LatestId, IReadOnlyList<Entry> Entries);
    private volatile Snapshot? current;

    public async Task<IReadOnlyList<Entry>> GetAsync(AppDbContext db, CancellationToken ct = default)
    {
        var count = await db.KnowledgeDocuments.CountAsync(ct);
        var latest = count == 0 ? 0 : await db.KnowledgeDocuments.MaxAsync(d => d.Id, ct);
        if (current is { } snapshot && snapshot.Count == count && snapshot.LatestId == latest) return snapshot.Entries;
        var rows = await db.KnowledgeDocuments.AsNoTracking().OrderBy(d => d.Id).ToListAsync(ct);
        var entries = rows.Select(d => new Entry(d.Id, d.Title, d.FileName, d.Words, d.CreatedAt, d.CreatedBy,
            Documents.Sources(d))).ToList();
        current = new Snapshot(rows.Count, rows.Count == 0 ? 0 : rows[^1].Id, entries);
        return entries;
    }

    public async Task<List<ChunkSource>> SourcesAsync(AppDbContext db, CancellationToken ct = default) =>
        [.. (await GetAsync(db, ct)).SelectMany(e => e.Sources)];
}
