using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using System.Text.Json.Nodes;
using EnglishUp.Api.Data;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging;

namespace EnglishUp.Api.Tests;

/// <summary>Returns a fixed grading and remembers what it was sent.</summary>
public class FakeWritingGrader : IWritingGrader
{
    public string Json { get; set; } = Sample;
    public HttpStatusCode? Failure { get; set; }
    public bool Empty { get; set; }
    /// <summary>When set, a grading waits here after signalling <see cref="Started"/>.</summary>
    public TaskCompletionSource? Hold { get; set; }
    public TaskCompletionSource Started { get; } = new(TaskCreationOptions.RunContinuationsAsynchronously);
    public string LastUser { get; private set; } = "";
    public string LastSystem { get; private set; } = "";
    /// <summary>When set, grading goes through this grader: the real Gemini one over a fake connection.</summary>
    public IWritingGrader? Through { get; set; }

    public const string Sample = """
        {
          "cefr": "a2",
          "summary": "Bài viết trả lời đủ ý chính.",
          "criteria": [
            { "key": "grammar", "score": 70, "comment": "Sai \"I am agree\"." },
            { "key": "task", "score": 120, "comment": "Đủ ý." },
            { "key": "coherence", "score": 60, "comment": "Thiếu từ nối." },
            { "key": "vocabulary", "score": -5, "comment": "Lặp từ \"nice\"." },
            { "key": "extra", "score": 10, "comment": "ignored" }
          ],
          "errors": [
            { "original": "I am agree", "correction": "I agree", "explanation": "Agree là động từ.", "type": "Grammar" },
            { "original": "words the learner never wrote", "correction": "x", "explanation": "invented", "type": "style" },
            { "original": "nice", "correction": "lovely", "explanation": "Đa dạng từ.", "type": "made-up" }
          ],
          "strengths": ["Rõ ràng", "", "Đúng thể loại", "Thân thiện", "Thừa"],
          "improvements": ["Thêm từ nối."],
          "rewrite": "Dear Mai, I agree with your plan."
        }
        """;

    public async Task<string> GradeAsync(string system, string user, CancellationToken ct = default)
    {
        if (Through is { } through) return await through.GradeAsync(system, user, ct);
        if (Failure is { } status) throw new HttpRequestException("fake", null, status);
        if (Empty) throw new EmptyGradingException();
        (LastSystem, LastUser) = (system, user);
        if (Hold is { } hold)
        {
            Started.TrySetResult();
            await hold.Task.WaitAsync(TimeSpan.FromSeconds(30), ct);
        }
        return Json;
    }
}

public class WritingTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private FakeWritingGrader Grader => (FakeWritingGrader)factory.Services.GetRequiredService<IWritingGrader>();
    private const string Text = "Dear Mai, I am agree with your plan. The park is nice and the weather is nice.";

    private static Task<HttpResponseMessage> Grade(HttpClient client, string text = Text, string promptId = "w1") =>
        client.PostAsJsonAsync("/api/writing/feedback", new { promptId, text, language = "vi" });

    [Fact]
    public async Task Feedback_ChecksTheModelsGrading()
    {
        Grader.Json = FakeWritingGrader.Sample;
        var client = await factory.SignedInClient();
        var response = await Grade(client);
        response.EnsureSuccessStatusCode();
        var feedback = (await response.Content.ReadFromJsonAsync<WritingFeedback>())!;

        // Four known criteria in a fixed order, clamped to 0-100; the overall score is their average.
        Assert.Equal(["task", "coherence", "vocabulary", "grammar"], feedback.Criteria.Select(c => c.Key));
        Assert.Equal([100, 60, 0, 70], feedback.Criteria.Select(c => c.Score));
        Assert.Equal(58, feedback.Score);
        Assert.Equal("A2", feedback.Cefr);
        // An error whose quote is not in the text is dropped; unknown types become grammar.
        Assert.Equal(["I am agree", "nice"], feedback.Errors.Select(e => e.Original));
        Assert.Equal("grammar", feedback.Errors[1].Type);
        Assert.Equal(["Rõ ràng", "Đúng thể loại", "Thân thiện"], feedback.Strengths);
        Assert.Equal(Writing.DailyGrades - 1, feedback.GradesLeft);
        // The model sees the task, its level and range, the word count and the feedback language.
        Assert.Contains("Task level: A2", Grader.LastUser);
        Assert.Contains("Word range: 60-100 words", Grader.LastUser);
        Assert.Contains("(17 words)", Grader.LastUser);
        Assert.Contains("Feedback language: Vietnamese", Grader.LastUser);
        Assert.Contains(Text, Grader.LastUser);
    }

    [Fact]
    public async Task Feedback_RequiresSignInAPromptAndText()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await Grade(factory.CreateClient())).StatusCode);
        var client = await factory.SignedInClient();
        Assert.Equal(HttpStatusCode.NotFound, (await Grade(client, promptId: "missing")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Grade(client, text: "   ")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await Grade(client, text: string.Join(' ', Enumerable.Repeat("word", Writing.MaxWords + 1)))).StatusCode);
    }

    [Fact]
    public void UserPrompt_GivesTheModelAVstepTasksEmailOrExtract()
    {
        using var vstep = System.Text.Json.JsonDocument.Parse("""
            { "level": "B1", "genre": "email", "minWords": 120, "maxWords": 180, "exam": "vstep1",
              "context": "Your friend Alex sent you an email. Read part of the email below.",
              "source": "Did you get home safely?", "prompt": "Write an email to reply to Alex." }
            """);
        var user = Writing.UserPrompt(vstep.RootElement, Text, "vi");
        Assert.Contains("VSTEP Writing Task 1", user);
        Assert.Contains("Read part of the email below.\n\"Did you get home safely?\"", user);
        Assert.Contains("Task: Write an email to reply to Alex.", user);

        using var plain = System.Text.Json.JsonDocument.Parse("""
            { "level": "A2", "genre": "email", "minWords": 60, "maxWords": 100, "prompt": "Invite a friend.",
              "context": "", "source": "" }
            """);
        Assert.DoesNotContain("VSTEP", Writing.UserPrompt(plain.RootElement, Text, "en"));
    }

    [Fact]
    public void Parse_RejectsAnUnreadableOrIncompleteGrading()
    {
        Assert.Null(Writing.Parse("not json", Text, 1));
        Assert.Null(Writing.Parse("""{ "criteria": [ { "key": "task", "score": 80, "comment": "" } ] }""", Text, 1));
    }

    /// <summary>The sample grading with one property replaced.</summary>
    private static string Sample(string property, object? value)
    {
        var grading = JsonNode.Parse(FakeWritingGrader.Sample)!.AsObject();
        grading[property] = JsonSerializer.SerializeToNode(value);
        return grading.ToJsonString();
    }

    [Theory]
    [InlineData("[]")]
    [InlineData("null")]
    [InlineData("42")]
    [InlineData("\"a grading\"")]
    [InlineData("""{ "criteria": {} }""")]
    [InlineData("""{ "criteria": [ 1, "task", null, [] ] }""")]
    public void Parse_RejectsJsonOfTheWrongShape(string json) => Assert.Null(Writing.Parse(json, Text, 1));

    [Theory]
    [InlineData("\"score\": 60", "\"score\": \"80\"")]
    [InlineData("\"score\": 60", "\"score\": null")]
    [InlineData("\"score\": 60", "\"score\": {}")]
    // Half a surrogate pair is valid JSON syntax but cannot be read as text.
    [InlineData("Bài viết trả lời đủ ý chính.", "\\ud800")]
    public void Parse_RejectsAValueItCannotRead(string value, string replacement)
    {
        var json = FakeWritingGrader.Sample.Replace(value, replacement);
        Assert.NotEqual(FakeWritingGrader.Sample, json);
        Assert.Null(Writing.Parse(json, Text, 1));
    }

    [Fact]
    public void Parse_SkipsListItemsOfTheWrongType()
    {
        var feedback = Writing.Parse(Sample("errors", new object?[] { 1, "nice", null, Array.Empty<int>() }), Text, 1)!;
        Assert.Empty(feedback.Errors);
        feedback = Writing.Parse(Sample("strengths", new object?[] { 1, null, new { }, "Rõ ràng" }), Text, 1)!;
        Assert.Equal(["Rõ ràng"], feedback.Strengths);
        Assert.Equal("", Writing.Parse(Sample("rewrite", new[] { "a" }), Text, 1)!.Rewrite);
    }

    private static string Rewrite(string value) => Writing.Parse(Sample("rewrite", value), Text, 1)!.Rewrite;

    [Fact]
    public void Parse_KeepsTheLinesAndParagraphsOfTheRewrite()
    {
        Assert.Equal("Dear Mai,\n\nI agree with your plan.\nSee you there.\n\nBest,\nAn",
            Rewrite("  \r\n Dear Mai, \r\n\r\nI   agree\twith your\u00a0plan. \r See you there.\n \n \n\nBest,\u2028An \n"));
    }

    [Fact]
    public void Parse_KeepsALongRewrite_AndCutsAnEndlessOneBetweenWords()
    {
        var essay = string.Join("\n\n", Enumerable.Repeat(string.Join(' ', Enumerable.Repeat("lighthouse", 100)), 10));
        Assert.Equal(essay, Rewrite(essay));

        var cut = Rewrite(string.Join(' ', Enumerable.Repeat("lighthouse", 3000)));
        Assert.InRange(cut.Length, Writing.MaxRewriteLength - 11, Writing.MaxRewriteLength);
        Assert.EndsWith(" lighthouse", cut);

        // Each emoji is two UTF-16 units; a single "a" in front puts the limit in the middle of one.
        cut = Rewrite("a" + string.Concat(Enumerable.Repeat("😀", Writing.MaxRewriteLength)));
        Assert.Equal(Writing.MaxRewriteLength - 1, cut.Length);
        new System.Text.UTF8Encoding(false, throwOnInvalidBytes: true).GetBytes(cut);
    }

    private const string Task60 =
        """{"id":"w-bad","title":"t","level":"A2","topic":"x","genre":"email","prompt":"p","minWords":60,"maxWords":100,"checklist":["a","b","c"]}""";

    [Theory]
    [InlineData("minWords", "\"60\"")]
    [InlineData("minWords", "60.5")]
    [InlineData("maxWords", "0")]
    [InlineData("maxWords", "99999999999")]
    [InlineData("level", "2")]
    [InlineData("genre", "[\"email\"]")]
    [InlineData("prompt", "{}")]
    public void Validate_RefusesAWritingTaskTheGradingCannotRead(string field, string value)
    {
        var task = JsonNode.Parse(Task60)!.AsObject();
        task[field] = JsonNode.Parse(value);
        var errors = Content.Validate("writing", "w-bad", JsonSerializer.SerializeToElement(task));
        Assert.Equal($"data.{field}", Assert.Single(errors).Key);
    }

    [Fact]
    public void Validate_AcceptsEverySeedWritingTask()
    {
        var tasks = Content.ReadSeed(Content.SeedFolder).Where(r => r.Kind == "writing").ToList();
        Assert.NotEmpty(tasks);
        Assert.All(tasks, row =>
        {
            using var json = JsonDocument.Parse(row.Json);
            Assert.Empty(Content.Validate(row.Kind, row.Id, json.RootElement));
        });
    }

    /// <summary>The next Vietnam day, so a test neither meets nor leaves behind part of the shared daily total.</summary>
    private void NewDay() => factory.Clock.Now = factory.Clock.Now.AddDays(1);

    private static async Task<int> GradesLeft(HttpClient client) =>
        (await (await Grade(client)).Content.ReadFromJsonAsync<WritingFeedback>())!.GradesLeft;

    [Fact]
    public async Task Feedback_DoesNotGradeABrokenStoredTask_NorCountIt()
    {
        NewDay();
        var store = factory.Services.GetRequiredService<ContentStore>();
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        // Written straight to the table: a row from before the save checked types.
        var row = new ContentItem
        {
            Kind = "writing", Id = "w-bad", Json = Task60.Replace("\"minWords\":60", "\"minWords\":\"60\""),
        };
        db.ContentItems.Add(row);
        await db.SaveChangesAsync();
        store.Invalidate();
        try
        {
            Grader.Json = FakeWritingGrader.Sample;
            var client = await factory.SignedInClient();
            for (var i = 0; i < 2; i++)
                Assert.Equal(HttpStatusCode.ServiceUnavailable, (await Grade(client, promptId: "w-bad")).StatusCode);
            Assert.Equal(Writing.DailyGrades - 1, await GradesLeft(client));
        }
        finally
        {
            db.ContentItems.Remove(row);
            await db.SaveChangesAsync();
            store.Invalidate();
            NewDay();
        }
    }

    private sealed class ListLogger : ILogger<GeminiWritingGrader>
    {
        public List<(LogLevel Level, string Message)> Entries { get; } = [];
        public IDisposable? BeginScope<TState>(TState state) where TState : notnull => null;
        public bool IsEnabled(LogLevel level) => true;
        public void Log<TState>(LogLevel level, EventId id, TState state, Exception? e,
            Func<TState, Exception?, string> format) => Entries.Add((level, format(state, e)));
    }

    /// <summary>A Gemini reply holding one candidate with this text.</summary>
    private static string Reply(string text, string finishReason) => JsonSerializer.Serialize(new
    {
        candidates = new[] { new { content = new { parts = new[] { new { text } } }, finishReason } },
        usageMetadata = new { candidatesTokenCount = 15990, thoughtsTokenCount = 10 },
    });

    private static GeminiWritingGrader RealGrader(HttpMessageHandler handler, ILogger<GeminiWritingGrader> log,
        HttpClient? http = null) => new(http ?? new HttpClient(handler), Settings(("Gemini:ApiKey", "test-key")), log);

    [Fact]
    public async Task Grader_AsksForRoomForTheLongestGrading_AndReturnsAFinishedOne()
    {
        var handler = new KeyedHandler([])
        {
            Failing = { ["test-key"] = (HttpStatusCode.OK, Reply(FakeWritingGrader.Sample, "STOP")) },
        };
        var log = new ListLogger();

        Assert.Equal(FakeWritingGrader.Sample.Trim(), await RealGrader(handler, log).GradeAsync("system", Text));

        using var sent = JsonDocument.Parse(Assert.Single(handler.Sent));
        Assert.Equal(16000,
            sent.RootElement.GetProperty("generationConfig").GetProperty("maxOutputTokens").GetInt32());
        Assert.Empty(log.Entries);
    }

    [Theory]
    [InlineData("{ \"summary\": \"I am agree")]
    [InlineData("")] // the ceiling was used up before any text
    public async Task Grader_ReportsACutOffGradingAsASpentCall_AndLogsWhy(string partial)
    {
        var handler = new KeyedHandler([])
        {
            Failing = { ["test-key"] = (HttpStatusCode.OK, Reply(partial, "MAX_TOKENS")) },
        };
        var log = new ListLogger();

        var e = await Assert.ThrowsAsync<TruncatedGradingException>(
            () => RealGrader(handler, log).GradeAsync("system", Text));

        Assert.IsAssignableFrom<SpentCallException>(e);
        var (level, message) = Assert.Single(log.Entries);
        Assert.Equal(LogLevel.Warning, level);
        Assert.Contains("MAX_TOKENS", message);
        Assert.Contains("maxOutputTokens 16000", message);
        Assert.Contains("reply tokens 15990, thinking tokens 10", message);
        // Neither the learner's words nor the key reach the log.
        Assert.DoesNotContain("I am agree", message);
        Assert.DoesNotContain("test-key", message);
    }

    [Theory]
    [InlineData(null)] // no answer before the timeout
    [InlineData("<html>")]
    [InlineData("null")]
    // Cut off at the output limit, even though what arrived would still parse.
    [InlineData("""{ "candidates": [ { "finishReason": "MAX_TOKENS", "content": { "parts": [ { "text": "{}" } ] } } ] }""")]
    public async Task Feedback_CountsACallThatTimedOutOrCameBackUnusable(string? body)
    {
        NewDay();
        HttpMessageHandler handler = body is null
            ? new SilentHandler()
            : new KeyedHandler([]) { Failing = { ["test-key"] = (HttpStatusCode.OK, body) } };
        var http = new HttpClient(handler);
        if (body is null) http.Timeout = TimeSpan.FromMilliseconds(50);
        try
        {
            var client = await factory.SignedInClient();
            Grader.Through = RealGrader(handler, new ListLogger(), http);
            Assert.Equal(HttpStatusCode.ServiceUnavailable, (await Grade(client)).StatusCode);
            (Grader.Through, Grader.Json) = (null, FakeWritingGrader.Sample);
            Assert.Equal(Writing.DailyGrades - 2, await GradesLeft(client));
        }
        finally
        {
            Grader.Through = null;
            NewDay();
        }
    }

    [Fact]
    public async Task Feedback_ReportsAGradingOfTheWrongShapeAs502()
    {
        NewDay();
        try
        {
            var client = await factory.SignedInClient();
            Grader.Json = "[]";
            Assert.Equal(HttpStatusCode.BadGateway, (await Grade(client)).StatusCode);
        }
        finally
        {
            Grader.Json = FakeWritingGrader.Sample;
            NewDay();
        }
    }

    [Fact]
    public async Task Feedback_ReportsAiOutagesAndTheDailyLimit()
    {
        var client = await factory.SignedInClient();
        Grader.Failure = HttpStatusCode.TooManyRequests;
        try
        {
            Assert.Equal(HttpStatusCode.ServiceUnavailable, (await Grade(client)).StatusCode);
        }
        finally
        {
            Grader.Failure = null;
        }
        // A call the model never took does not count toward the limit.
        for (var i = 0; i < Writing.DailyGrades; i++) (await Grade(client)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Grade(client)).StatusCode);
    }

    [Fact]
    public async Task Feedback_CountsEveryCallTheModelAnswered()
    {
        var client = await factory.SignedInClient();

        Grader.Json = "{}";
        Assert.Equal(HttpStatusCode.BadGateway, (await Grade(client)).StatusCode);
        Grader.Empty = true;
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await Grade(client)).StatusCode);
        (Grader.Empty, Grader.Json) = (false, FakeWritingGrader.Sample);

        var feedback = (await (await Grade(client)).Content.ReadFromJsonAsync<WritingFeedback>())!;
        Assert.Equal(Writing.DailyGrades - 3, feedback.GradesLeft);
    }

    [Fact]
    public async Task Feedback_RunsOneGradingPerLearnerAtATime()
    {
        var client = await factory.SignedInClient();
        Grader.Json = FakeWritingGrader.Sample;
        var hold = new TaskCompletionSource(TaskCreationOptions.RunContinuationsAsynchronously);
        Grader.Hold = hold;
        try
        {
            var first = Grade(client);
            await Grader.Started.Task.WaitAsync(TimeSpan.FromSeconds(30));
            Assert.Equal(HttpStatusCode.Conflict, (await Grade(client)).StatusCode);
            hold.SetResult();
            (await first).EnsureSuccessStatusCode();
        }
        finally
        {
            Grader.Hold = null;
        }
        // The refused request took nothing, and the next one may run.
        var feedback = (await (await Grade(client)).Content.ReadFromJsonAsync<WritingFeedback>())!;
        Assert.Equal(Writing.DailyGrades - 2, feedback.GradesLeft);
    }

    [Fact]
    public async Task Feedback_StopsEveryoneAtTheDailyTotal_UntilTheNextDay()
    {
        Grader.Json = FakeWritingGrader.Sample;
        var quota = factory.Services.GetRequiredService<Writing.Quota>();
        var client = await factory.SignedInClient();
        // Other learners take whatever the tests before this one have left of today's total.
        for (var i = 0; i <= Writing.DailyTotal; i++)
        {
            var other = quota.TryReserve($"other-{i}", factory.Clock.Now);
            if (other.Refusal != Writing.Refusal.None) break;
            quota.Finish($"other-{i}", other, spent: true);
        }

        // 503, because the app reads 429 as the learner's own gradings being used up.
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await Grade(client)).StatusCode);
        factory.Clock.Now = factory.Clock.Now.AddDays(1);
        // The access token has expired by then, so a learner signs in afresh.
        (await Grade(await factory.SignedInClient())).EnsureSuccessStatusCode();
    }

    [Fact]
    public void Quota_DoesNotRefundYesterdaysCallToday()
    {
        var quota = new Writing.Quota(Settings(("Gemini:WritingPerDay", "1")));
        var now = DateTimeOffset.UtcNow;
        var yesterday = quota.TryReserve("a", now);
        Assert.Equal((Writing.Refusal.None, 0), (yesterday.Refusal, yesterday.Left));
        Assert.Equal(Writing.Refusal.None, quota.TryReserve("b", now.AddDays(1)).Refusal);
        quota.Finish("a", yesterday, spent: false);
        Assert.Equal(Writing.Refusal.DayLimit, quota.TryReserve("c", now.AddDays(1)).Refusal);
    }

    [Fact]
    public void Quota_LetsOnlyOneOfManyRequestsSentTogetherThrough()
    {
        var quota = new Writing.Quota(Settings());
        var now = DateTimeOffset.UtcNow;
        var results = new Writing.Reservation[30];
        Parallel.For(0, results.Length, i => results[i] = quota.TryReserve("a", now));
        Assert.Single(results, r => r.Refusal == Writing.Refusal.None);
    }

    [Fact]
    public async Task Feedback_RateLimitsRequests_WithoutSayingTheGradingsAreUsedUp()
    {
        var client = await factory.SignedInClient();
        for (var i = 0; i < RateLimits.GradingRequestsPerMinute; i++)
            Assert.Equal(HttpStatusCode.NotFound, (await Grade(client, promptId: "missing")).StatusCode);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await Grade(client, promptId: "missing")).StatusCode);
        // The limit is each learner's own.
        var another = await factory.SignedInClient();
        Assert.Equal(HttpStatusCode.NotFound, (await Grade(another, promptId: "missing")).StatusCode);
    }

    private static IConfiguration Settings(params (string, string)[] pairs) =>
        new ConfigurationBuilder().AddInMemoryCollection(pairs.Select(p => KeyValuePair.Create(p.Item1, (string?)p.Item2)))
            .Build();
}
