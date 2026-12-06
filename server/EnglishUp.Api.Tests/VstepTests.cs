using System.Net;
using System.Net.Http.Json;
using Microsoft.Extensions.DependencyInjection;

namespace EnglishUp.Api.Tests;

/// <summary>Returns a fixed VSTEP marking and remembers what it was sent.</summary>
public class FakeVstepGrader : IVstepGrader
{
    public string Json { get; set; } = Sample;
    public HttpStatusCode? Failure { get; set; }
    public int Calls { get; private set; }
    public string LastUser { get; private set; } = "";

    public const string Sample = """
        {
          "task1": {
            "criteria": [
              { "key": "Grammar", "score": 6.2, "comment": "Few complex sentences." },
              { "key": "task", "score": 12, "comment": "Every question answered." },
              { "key": "organisation", "score": 6.3, "comment": "Clear paragraphs." },
              { "key": "vocabulary", "score": -3, "comment": "Repeats \"good\"." },
              { "key": "extra", "score": 9, "comment": "ignored" }
            ],
            "summary": "A clear reply."
          },
          "task2": {
            "criteria": [
              { "key": "task", "score": 7, "comment": "Both sides discussed." },
              { "key": "organisation", "score": 6.75, "comment": "" },
              { "key": "vocabulary", "score": 6, "comment": "Some range." },
              { "key": "grammar", "score": 5.5, "comment": "Tense slips." }
            ],
            "summary": "A balanced essay."
          },
          "speaking": {
            "criteria": [
              { "key": "grammar", "score": 6, "comment": "Simple sentences." },
              { "key": "vocabulary", "score": 6.5, "comment": "Topic words." },
              { "key": "pronunciation", "score": 6, "comment": "An estimate from the transcript." },
              { "key": "fluency", "score": 5, "comment": "Short answers." },
              { "key": "discourse", "score": 5.5, "comment": "Few linking words." }
            ],
            "summary": "Answers need more detail."
          }
        }
        """;

    public Task<string> GradeAsync(string system, string user, CancellationToken ct = default)
    {
        if (Failure is { } status) throw new HttpRequestException("fake", null, status);
        Calls++;
        LastUser = user;
        return Task.FromResult(Json);
    }
}

public class VstepTests(ApiFactory factory) : IClassFixture<ApiFactory>
{
    private FakeVstepGrader Grader => (FakeVstepGrader)factory.Services.GetRequiredService<IVstepGrader>();
    private const string Email = "Dear Mark, our English club meets every Friday evening and we play games in English.";
    private const string Essay = "Online learning is flexible, but classrooms give students teachers and friends.";
    private static readonly object[] Spoken =
    [
        new { part = 1, question = 0, text = "I usually read books and play badminton", seconds = 12.0 },
        new { part = 2, question = 0, text = "I think camping is the best choice because it is cheap", seconds = 60.0 },
        new { part = 3, question = 2, text = "Speaking is more important", seconds = 9.0 },
    ];

    private static Task<HttpResponseMessage> Grade(HttpClient client, string examId = "vstep-1", string task1 = Email,
        string task2 = Essay, object[]? speaking = null, bool noSpeaking = false) =>
        client.PostAsJsonAsync("/api/vstep/grade", new
        {
            examId, language = "vi", task1, task2, speaking = noSpeaking ? null : speaking ?? Spoken,
        });

    [Fact]
    public void Exams_LoadFromTheAppsOwnTests()
    {
        var exam = Assert.Single(Vstep.Exams, e => e.Id == "vstep-1");
        Assert.Equal(120, exam.Writing.Task1.MinWords);
        Assert.Equal(250, exam.Writing.Task2.MinWords);
        Assert.Equal("What was the last thing you bought for someone else?",
            Vstep.QuestionFor(exam, new(1, 5, "", 0)));
        Assert.Contains("camping in a national park", Vstep.QuestionFor(exam, new(2, 0, "", 0)));
        Assert.Contains(exam.Speaking.Part3.Topic, Vstep.QuestionFor(exam, new(3, 0, "", 0)));
        Assert.Equal(exam.Speaking.Part3.FollowUps[2], Vstep.QuestionFor(exam, new(3, 3, "", 0)));
        Assert.Null(Vstep.QuestionFor(exam, new(1, 6, "", 0)));
        Assert.Null(Vstep.QuestionFor(exam, new(2, 1, "", 0)));
        Assert.Null(Vstep.QuestionFor(exam, new(3, 4, "", 0)));
        Assert.Null(Vstep.QuestionFor(exam, new(4, 0, "", 0)));
    }

    [Fact]
    public async Task Grade_RequiresSignInAndAKnownTest()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await Grade(factory.CreateClient())).StatusCode);
        var client = await factory.SignedInClient();
        Assert.Equal(HttpStatusCode.NotFound, (await Grade(client, examId: "missing")).StatusCode);
    }

    [Fact]
    public async Task Grade_ChecksTheModelsMarks_AndSendsTheTestsOwnTasks()
    {
        Grader.Json = FakeVstepGrader.Sample;
        var client = await factory.SignedInClient();
        var response = await Grade(client);
        response.EnsureSuccessStatusCode();
        var grade = (await response.Content.ReadFromJsonAsync<VstepGrade>())!;

        // Known criteria in a fixed order, clamped to 0-10 and put on the half point; unknown keys are dropped.
        Assert.Equal(Vstep.WritingKeys, grade.Task1.Criteria.Select(c => c.Key));
        Assert.Equal([10, 6.5, 0, 6], grade.Task1.Criteria.Select(c => c.Score));
        Assert.Equal([7, 7, 6, 5.5], grade.Task2.Criteria.Select(c => c.Score));
        Assert.Equal(Vstep.SpeakingKeys, grade.Speaking!.Criteria.Select(c => c.Key));
        Assert.Equal("A clear reply.", grade.Task1.Summary);
        Assert.Equal(Vstep.DailyGrades - 1, grade.GradesLeft);
        // The model gets the tasks and questions from the app's own test, the texts and the pace of the answers.
        var exam = Vstep.Exams[0];
        Assert.Contains("Feedback language: Vietnamese", Grader.LastUser);
        Assert.Contains(exam.Writing.Task1.Source, Grader.LastUser);
        Assert.Contains(exam.Writing.Task2.Prompt, Grader.LastUser);
        Assert.Contains($"Candidate's text (15 words):\n<<<\n{Email}", Grader.LastUser.ReplaceLineEndings("\n"));
        Assert.Contains("Question: What do you usually do in your free time?", Grader.LastUser);
        Assert.Contains(exam.Speaking.Part3.FollowUps[1], Grader.LastUser);
        Assert.Contains("words per minute", Grader.LastUser);
    }

    [Fact]
    public async Task Grade_GivesAnEmptyPartZero_AndAnEmptyTestCostsNoGrading()
    {
        Grader.Json = FakeVstepGrader.Sample;
        var client = await factory.SignedInClient();
        var calls = Grader.Calls;
        var empty = await Grade(client, task1: " ", task2: "",
            speaking: [new { part = 1, question = 0, text = "", seconds = 5.0 }]);
        empty.EnsureSuccessStatusCode();
        var nothing = (await empty.Content.ReadFromJsonAsync<VstepGrade>())!;
        Assert.Equal(calls, Grader.Calls);
        Assert.All(nothing.Task1.Criteria.Concat(nothing.Speaking!.Criteria), c => Assert.Equal(0, c.Score));
        Assert.Equal(Vstep.DailyGrades, nothing.GradesLeft);

        // Task 2 left empty scores 0 whatever the model says about it; the rest is marked.
        var half = (await (await Grade(client, task2: "")).Content.ReadFromJsonAsync<VstepGrade>())!;
        Assert.All(half.Task2.Criteria, c => Assert.Equal(0, c.Score));
        Assert.Equal(10, half.Task1.Criteria[0].Score);
        Assert.Contains("(nothing written)", Grader.LastUser);
    }

    [Fact]
    public async Task Grade_LeavesTheSpeakingOut_WhenItWasNotTaken()
    {
        Grader.Json = FakeVstepGrader.Sample.Replace("\"speaking\"", "\"unused\"");
        var client = await factory.SignedInClient();
        var response = await Grade(client, noSpeaking: true);
        response.EnsureSuccessStatusCode();
        Assert.Null((await response.Content.ReadFromJsonAsync<VstepGrade>())!.Speaking);
        Assert.Contains("SPEAKING: not taken", Grader.LastUser);
    }

    [Fact]
    public async Task Grade_RefusesAnswersToQuestionsTheTestDoesNotHave()
    {
        var client = await factory.SignedInClient();
        object[][] wrong =
        [
            [new { part = 1, question = 6, text = "x", seconds = 5.0 }],
            [new { part = 4, question = 0, text = "x", seconds = 5.0 }],
            [new { part = 1, question = 0, text = "x", seconds = 5.0 }, new { part = 1, question = 0, text = "y", seconds = 5.0 }],
            [new { part = 2, question = 0, text = "x", seconds = 1000.0 }],
            [new { part = 2, question = 0, text = new string('a', Vstep.MaxAnswerLength + 1), seconds = 5.0 }],
        ];
        foreach (var speaking in wrong)
            Assert.Equal(HttpStatusCode.BadRequest, (await Grade(client, speaking: speaking)).StatusCode);
        var tooLong = string.Join(' ', Enumerable.Repeat("word", Writing.MaxWords + 1));
        Assert.Equal(HttpStatusCode.BadRequest, (await Grade(client, task2: tooLong)).StatusCode);
    }

    [Fact]
    public async Task Grade_ReportsAiOutages_AndStopsAtTheLearnersDailyLimit()
    {
        var client = await factory.SignedInClient();
        Grader.Failure = HttpStatusCode.ServiceUnavailable;
        try
        {
            Assert.Equal(HttpStatusCode.ServiceUnavailable, (await Grade(client)).StatusCode);
        }
        finally
        {
            Grader.Failure = null;
        }
        // The outage gave the place back, so all of today's gradings are still there.
        Grader.Json = FakeVstepGrader.Sample;
        for (var i = 0; i < Vstep.DailyGrades; i++) (await Grade(client)).EnsureSuccessStatusCode();
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Grade(client)).StatusCode);

        Grader.Json = "{ \"task1\": {} }";
        var other = await factory.SignedInClient();
        Assert.Equal(HttpStatusCode.BadGateway, (await Grade(other)).StatusCode);
        Grader.Json = FakeVstepGrader.Sample;
    }

    [Fact]
    public void Parse_RejectsAnUnreadableOrIncompleteMarking()
    {
        List<VstepAnswer> spoken = [new(1, 0, "I read books", 10)];
        Assert.Null(Vstep.Parse("not json", Email, Essay, spoken, "en", 1));
        Assert.Null(Vstep.Parse("[]", Email, Essay, spoken, "en", 1));
        var noFluency = FakeVstepGrader.Sample.Replace("\"fluency\"", "\"speed\"");
        Assert.Null(Vstep.Parse(noFluency, Email, Essay, spoken, "en", 1));
        // Without speaking, its marks are not needed.
        Assert.NotNull(Vstep.Parse(noFluency, Email, Essay, null, "en", 1));
    }
}
