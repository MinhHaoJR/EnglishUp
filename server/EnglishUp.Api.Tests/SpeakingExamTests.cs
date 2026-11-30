using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.Extensions.DependencyInjection;

namespace EnglishUp.Api.Tests;

/// <summary>Stands in for Gemini in the speaking test: transcripts come from a queue, the marking is fixed.</summary>
public class FakeExaminer : IExaminer
{
    public const string DefaultAnswer =
        "I live in Da Nang and I really enjoy the beaches there because they are clean and quiet.";

    public Queue<string> Transcripts { get; } = new();
    public string FollowUp { get; set; } = "";
    public HttpStatusCode? Failure { get; set; }
    public string MarkJson { get; set; } = SampleMark;
    public int Hearings { get; private set; }
    public string LastHearing { get; private set; } = "";
    public string LastMarking { get; private set; } = "";

    public const string SampleMark = """
        {
          "criteria": [
            { "key": "pronunciation", "band": 6, "comment": "Âm \"th\" chưa rõ." },
            { "key": "fluency", "band": 6, "comment": "Nói khá liền mạch." },
            { "key": "grammar", "band": 5.4, "comment": "Sai \"I am live\"." },
            { "key": "lexical", "band": 12, "comment": "Từ vựng đa dạng." }
          ],
          "summary": "Bạn trả lời đủ ý.",
          "strengths": ["Trả lời đúng câu hỏi."],
          "pronunciation": "Luyện âm th: đặt lưỡi giữa hai hàm răng.",
          "answers": [
            { "turn": 2, "comment": "Thêm ví dụ.", "better": "I really like it because it is calm." },
            { "turn": 2, "comment": "Duplicate.", "better": "Ignored." },
            { "turn": 99, "comment": "No such turn.", "better": "Ignored." }
          ],
          "skills": [
            { "key": "sounds", "why": "Âm th bị đọc thành t." },
            { "key": "dancing", "why": "Not a skill the app teaches." },
            { "key": "extend", "why": "Nhiều câu trả lời quá ngắn." }
          ]
        }
        """;

    public Task<string> HearAsync(string system, string prompt, byte[] wav, CancellationToken ct = default)
    {
        if (Failure is { } status) throw new HttpRequestException("Gemini failed", null, status);
        Hearings++;
        LastHearing = prompt;
        var transcript = Transcripts.TryDequeue(out var next) ? next : DefaultAnswer;
        return Task.FromResult(JsonSerializer.Serialize(new
        {
            transcript,
            sounds = new object[]
            {
                new { word = "think", heard = "tink", kind = "th", sure = true },
                new { word = "three", heard = "tree", kind = "th", sure = false },
            },
            delivery = "Steady pace with short pauses.",
            followUp = FollowUp,
        }));
    }

    public Task<string> MarkAsync(string system, string prompt, CancellationToken ct = default)
    {
        if (Failure is { } status) throw new HttpRequestException("Gemini failed", null, status);
        LastMarking = prompt;
        return Task.FromResult(MarkJson);
    }
}

public class SpeakingExamTests
{
    /// <summary>A recorded answer: a loud tone for each second listed, silence for each 0.</summary>
    private static byte[] Answer(params int[] seconds)
    {
        var samples = new List<short>();
        foreach (var loud in seconds)
            for (var i = 0; i < ExamAudio.Rate; i++)
                samples.Add(loud == 0 ? (short)0 : (short)(6000 * Math.Sin(2 * Math.PI * 220 * i / ExamAudio.Rate)));
        return ExamAudio.Wav([.. samples]);
    }

    private static HttpContent Wav(byte[] wav)
    {
        var content = new ByteArrayContent(wav);
        content.Headers.ContentType = new MediaTypeHeaderValue("audio/wav");
        return content;
    }

    private static FakeExaminer Examiner(ApiFactory factory) =>
        (FakeExaminer)factory.Services.GetRequiredService<IExaminer>();

    private static async Task<ExamStarted> Start(HttpClient client, string mode = "short")
    {
        var response = await client.PostAsJsonAsync("/api/speaking/exam", new { mode, language = "vi" });
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<ExamStarted>())!;
    }

    private static async Task<ExamHeard> Reply(HttpClient client, Guid id, byte[]? wav = null)
    {
        var response = await client.PostAsync($"/api/speaking/exam/{id}/answer", Wav(wav ?? Answer(1, 1)));
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<ExamHeard>())!;
    }

    // ---------------------------------------------------------------- the plan and the bank

    [Fact]
    public void TheBankShipsWithTheApiAndEveryPlanFollowsTheTestsParts()
    {
        var bank = SpeakingExam.Bank;
        for (var seed = 0; seed < 20; seed++)
        {
            var shortTest = SpeakingExam.Plan(bank, "short", new Random(seed));
            Assert.Equal(5, shortTest.Count);
            Assert.All(shortTest, s => Assert.Equal(1, s.Part));
            Assert.Contains(bank.Part1.Where(t => t.Opening), t => t.Topic == shortTest[0].Topic);
            Assert.StartsWith(SpeakingExam.OpeningLine, shortTest[0].Intro);
            Assert.Equal(2, shortTest.Select(s => s.Topic).Distinct().Count());

            var full = SpeakingExam.Plan(bank, "full", new Random(seed));
            Assert.Equal([1, 1, 1, 1, 2, 2, 3, 3, 3, 3], full.Select(s => s.Part));
            var talk = full[4];
            Assert.Equal("talk", talk.Kind);
            Assert.NotNull(talk.Card);
            Assert.Equal(SpeakingExam.TalkSeconds, talk.Seconds);
            var card = bank.Part2.Single(c => c.Topic == talk.Question);
            Assert.Equal(card.FollowUp, full[5].Question);
            Assert.Equal(card.Part3.Take(4), full.Skip(6).Select(s => s.Question));
            // Each topic's questions keep the bank's order and open with its first question.
            foreach (var group in full.Where(s => s.Part == 1).GroupBy(s => s.Topic))
            {
                var questions = bank.Part1.Single(t => t.Topic == group.Key).Questions;
                Assert.Equal(questions[0], group.First().Question);
                Assert.Equal(group.Select(s => questions.IndexOf(s.Question)).Order(), group.Select(s => questions.IndexOf(s.Question)));
            }
        }
    }

    [Fact]
    public void TheTalkComesWithItsCueCardAndOneMinuteToPrepareOnlyTheFirstTime()
    {
        var talk = SpeakingExam.Plan(SpeakingExam.Bank, "full", new Random(3))[4];
        var prompt = SpeakingExam.PromptFor(talk, "Thank you.");
        Assert.Equal(SpeakingExam.PrepSeconds, prompt.PrepSeconds);
        Assert.Equal(talk.Card, prompt.Card);
        Assert.StartsWith("Thank you. " + SpeakingExam.TalkIntro, prompt.Text);
        Assert.EndsWith("Here is your topic: " + talk.Question, prompt.Text);
        Assert.Equal(0, SpeakingExam.PromptFor(talk, prepare: false).PrepSeconds);
        Assert.Contains("You should say:", SpeakingExam.HearingPrompt(talk));
    }

    // ---------------------------------------------------------------- audio

    [Fact]
    public void ReadsOnlySixteenKilohertzMonoPcmWav()
    {
        var wav = Answer(1);
        Assert.Equal(ExamAudio.Rate, ExamAudio.Read(wav)!.Length);
        Assert.Null(ExamAudio.Read("not a wav file at all, just some text here....."u8));
        Assert.Null(ExamAudio.Read(PiperSpeech.Wav(new byte[3200], 22050)));
        var stereo = (byte[])wav.Clone();
        stereo[22] = 2;
        Assert.Null(ExamAudio.Read(stereo));
        // A recorder that stopped early leaves a data size larger than the file: what is there is read.
        Assert.Equal(ExamAudio.Rate / 2, ExamAudio.Read(wav.AsSpan(0, 44 + ExamAudio.Rate))!.Length);
    }

    [Fact]
    public void MeasuresSpeechAndLongPausesButNotTheSilenceAround()
    {
        var stats = ExamAudio.Measure(ExamAudio.Read(Answer(0, 1, 0, 0, 0, 1, 1, 0, 1, 0))!);
        Assert.Equal(10, stats.Seconds);
        Assert.Equal(4, stats.SpeechSeconds);
        // Three silent seconds between speech is one long pause; a one-second gap is not.
        Assert.Equal(1, stats.LongPauses);
        Assert.Equal(3, stats.LongestPause);
        Assert.Equal(0, ExamAudio.Measure(ExamAudio.Read(Answer(0, 0))!).SpeechSeconds);
    }

    // ---------------------------------------------------------------- reading the model

    [Fact]
    public void KeepsOnlySoundsTheModelWasSureOfAndOneShortFollowUp()
    {
        var heard = SpeakingExam.ParseHeard("""
            {
              "transcript": "  I tink   it is good. ",
              "sounds": [
                { "word": "think", "heard": "tink", "kind": "th", "sure": true },
                { "word": "good", "heard": "good", "kind": "vowel", "sure": true },
                { "word": "it", "heard": "eat", "kind": "vowel", "sure": false },
                { "word": "is", "heard": "iz", "kind": "grammar", "sure": true },
                { "word": "", "heard": "x", "kind": "th", "sure": true }
              ],
              "delivery": "Clear.",
              "followUp": "Why do you think so?"
            }
            """)!;
        Assert.Equal("I tink it is good.", heard.Transcript);
        Assert.Equal([new SoundIssue("think", "tink", "th", 1)], heard.Sounds);
        Assert.Equal("Why do you think so?", heard.FollowUp);
        Assert.Equal("", SpeakingExam.ParseHeard("""{ "transcript": "Yes.", "followUp": "Tell me more." }""")!.FollowUp);
        Assert.Equal("", SpeakingExam.ParseHeard("""{ "transcript": "Yes.", "followUp": "Why? And where?" }""")!.FollowUp);
        Assert.Null(SpeakingExam.ParseHeard("[1, 2]"));
        Assert.Null(SpeakingExam.ParseHeard("not json"));
    }

    [Theory]
    [InlineData(new[] { 6, 6, 6, 6 }, 6.0)]
    [InlineData(new[] { 6, 6, 6, 7 }, 6.5)]
    [InlineData(new[] { 6, 7, 7, 7 }, 7.0)]
    [InlineData(new[] { 5, 6, 6, 6 }, 6.0)]
    [InlineData(new[] { 5, 5, 6, 6 }, 5.5)]
    [InlineData(new[] { 4, 5, 5, 5 }, 5.0)]
    public void RoundsTheOverallBandAsIeltsDoes(int[] bands, double overall) =>
        Assert.Equal(overall, SpeakingExam.Overall(bands));

    [Fact]
    public void ChecksTheMarkingAndWorksOutTheOverallBandItself()
    {
        var stats = new ExamStats(60, 120, 120, 2, 1, 90);
        var report = SpeakingExam.ParseReport(FakeExaminer.SampleMark, 3, [], stats)!;
        Assert.Equal(["fluency", "lexical", "grammar", "pronunciation"], report.Criteria.Select(c => c.Key));
        Assert.Equal([6, 9, 5, 6], report.Criteria.Select(c => c.Band));
        Assert.Equal(6.5, report.Overall);
        Assert.Equal([2], report.Answers.Select(a => a.Turn));
        Assert.Equal(["sounds", "extend"], report.Skills.Select(s => s.Key));
        Assert.Equal(stats, report.Stats);
        Assert.Null(SpeakingExam.ParseReport("""{ "criteria": [ { "key": "fluency", "band": 6, "comment": "" } ] }""", 3, [], stats));
    }

    [Fact]
    public void AsksAgainWhenNothingWasHeardAndFollowsUpOneVeryShortAnswer()
    {
        var session = new SpeakingExam.Session(Guid.NewGuid(), "u", "short", "vi",
            SpeakingExam.Plan(SpeakingExam.Bank, "short", new Random(1)), DateTimeOffset.UtcNow);
        var first = session.Steps[0].Question;
        SpeakingExam.Heard Said(string text, string followUp = "") => new(text, [], "", followUp);

        var again = SpeakingExam.Advance(session, Said(""), 0)!;
        Assert.StartsWith("Sorry, I didn't catch that.", again.Text);
        Assert.EndsWith(first, again.Text);
        // Still nothing: the examiner moves on.
        var moved = SpeakingExam.Advance(session, Said(""), 0)!;
        Assert.Equal(session.Steps[1].Question, moved.Question);
        Assert.StartsWith("Let's move on.", moved.Text);

        var probe = SpeakingExam.Advance(session, Said("Yes, I do.", "What do you like about it?"), 1)!;
        Assert.Equal("What do you like about it?", probe.Question);
        Assert.Equal(SpeakingExam.ProbeSeconds, probe.AnswerSeconds);
        // The follow-up's own short answer does not get another one.
        var next = SpeakingExam.Advance(session, Said("Food."), 2)!;
        Assert.Equal(session.Steps[2].Question, next.Question);
        var plain = SpeakingExam.Advance(session, Said("Not really."), 3)!;
        Assert.Equal("Why is that?", plain.Question);
    }

    // ---------------------------------------------------------------- the endpoints

    [Fact]
    public async Task AShortTestRunsFromTheFirstQuestionToItsMarkedReport()
    {
        using var factory = new ApiFactory();
        var client = await factory.SignedInClient();
        var examiner = Examiner(factory);

        var status = await client.GetFromJsonAsync<ExamStatus>("/api/speaking/exam/status");
        Assert.Equal(new ExamStatus(SpeakingExam.PerLearnerPerDay, SpeakingExam.PerLearnerPerDay), status);
        var started = await Start(client);
        Assert.Equal(5, started.Questions);
        Assert.Equal(SpeakingExam.PerLearnerPerDay - 1, started.ExamsLeft);
        Assert.Equal(1, started.Prompt.Part);
        Assert.StartsWith(SpeakingExam.OpeningLine, started.Prompt.Text);
        Assert.Equal(SpeakingExam.Part1Seconds, started.Prompt.AnswerSeconds);

        ExamHeard heard = null!;
        for (var i = 0; i < 5; i++)
        {
            heard = await Reply(client, started.Id);
            Assert.Equal(FakeExaminer.DefaultAnswer, heard.Transcript);
            Assert.Equal(2, heard.Seconds);
            Assert.Equal(i + 1, heard.Answered);
        }
        Assert.Null(heard.Next);
        Assert.Equal(SpeakingExam.ClosingLine, heard.Closing);
        Assert.Equal(HttpStatusCode.Conflict,
            (await client.PostAsync($"/api/speaking/exam/{started.Id}/answer", Wav(Answer(1)))).StatusCode);

        var response = await client.PostAsJsonAsync($"/api/speaking/exam/{started.Id}/finish", new { facePresence = 140 });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("no-store", response.Headers.CacheControl?.ToString());
        var report = (await response.Content.ReadFromJsonAsync<ExamReport>())!;
        Assert.Equal(6.5, report.Overall);
        Assert.Equal([new SoundIssue("think", "tink", "th", 5)], report.Sounds);
        Assert.Equal(new ExamStats(10, 90, 540, 0, 0, 100), report.Stats);
        Assert.Contains("Feedback language: Vietnamese", examiner.LastMarking);
        Assert.Contains($"<<<{FakeExaminer.DefaultAnswer}>>>", examiner.LastMarking);
        Assert.Contains("think heard as \"tink\" (th) x5", examiner.LastMarking);

        // Asking again returns the same report without marking again.
        examiner.MarkJson = "broken";
        Assert.Equal(6.5, (await (await client.PostAsJsonAsync($"/api/speaking/exam/{started.Id}/finish", new { }))
            .Content.ReadFromJsonAsync<ExamReport>())!.Overall);
    }

    [Fact]
    public async Task SilenceIsAskedAgainWithoutCallingTheModelAndAShortAnswerGetsAFollowUp()
    {
        using var factory = new ApiFactory();
        var client = await factory.SignedInClient();
        var examiner = Examiner(factory);
        var started = await Start(client);

        var silent = await Reply(client, started.Id, Answer(0, 0, 0));
        Assert.Equal(0, examiner.Hearings);
        Assert.Equal("", silent.Transcript);
        Assert.StartsWith("Sorry, I didn't catch that.", silent.Next!.Text);
        Assert.Equal(0, silent.Answered);

        examiner.Transcripts.Enqueue("Yes, I do.");
        examiner.FollowUp = "What do you enjoy most about it?";
        var probe = await Reply(client, started.Id);
        Assert.Equal("What do you enjoy most about it?", probe.Next!.Question);
        Assert.Equal(0, probe.Answered);
        Assert.Contains("The examiner asked", examiner.LastHearing);
    }

    [Fact]
    public async Task AModelOutageKeepsTheQuestionSoTheSameAnswerCanBeSentAgain()
    {
        using var factory = new ApiFactory();
        var client = await factory.SignedInClient();
        var examiner = Examiner(factory);
        var started = await Start(client);

        examiner.Failure = HttpStatusCode.ServiceUnavailable;
        var failed = await client.PostAsync($"/api/speaking/exam/{started.Id}/answer", Wav(Answer(1, 1)));
        Assert.Equal(HttpStatusCode.ServiceUnavailable, failed.StatusCode);

        examiner.Failure = null;
        var heard = await Reply(client, started.Id);
        Assert.Equal(FakeExaminer.DefaultAnswer, heard.Transcript);
        Assert.Equal(1, heard.Answered);
        Assert.Equal(1, examiner.Hearings);
    }

    [Fact]
    public async Task RefusesWhatIsNotARecordingOfTheTestTakersOwnTest()
    {
        using var factory = new ApiFactory();
        var client = await factory.SignedInClient();
        var other = await factory.SignedInClient();
        var started = await Start(client);

        Assert.Equal(HttpStatusCode.Unauthorized,
            (await factory.CreateClient().PostAsJsonAsync("/api/speaking/exam", new { mode = "short" })).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,
            (await other.PostAsync($"/api/speaking/exam/{started.Id}/answer", Wav(Answer(1)))).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound,
            (await client.PostAsync($"/api/speaking/exam/{Guid.NewGuid()}/answer", Wav(Answer(1)))).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await client.PostAsync($"/api/speaking/exam/{started.Id}/answer", new StringContent("hello"))).StatusCode);
        Assert.Equal(HttpStatusCode.RequestEntityTooLarge,
            (await client.PostAsync($"/api/speaking/exam/{started.Id}/answer", Wav(new byte[SpeakingExam.MaxAudioBytes + 1]))).StatusCode);
        // One answer is too little to mark.
        await Reply(client, started.Id);
        Assert.Equal(HttpStatusCode.UnprocessableEntity,
            (await client.PostAsJsonAsync($"/api/speaking/exam/{started.Id}/finish", new { })).StatusCode);
    }

    [Fact]
    public async Task ALearnerHasThreeTestsADayAndATestNeverAnsweredIsGivenBack()
    {
        using var factory = new ApiFactory();
        // Ten minutes before midnight in Vietnam, so the next day comes while the learner's token is still valid.
        factory.Clock.Now = new DateTimeOffset(DateTimeOffset.UtcNow.UtcDateTime.Date.AddHours(16).AddMinutes(50), TimeSpan.Zero);
        var client = await factory.SignedInClient();

        // Abandoned before the first answer (an outage, a closed tab): it does not count.
        await Start(client);
        Assert.Equal(SpeakingExam.PerLearnerPerDay - 1, (await Start(client)).ExamsLeft);

        for (var i = 0; i < SpeakingExam.PerLearnerPerDay; i++)
        {
            var started = await Start(client);
            await Reply(client, started.Id);
        }
        var refused = await client.PostAsJsonAsync("/api/speaking/exam", new { mode = "full" });
        Assert.Equal(HttpStatusCode.TooManyRequests, refused.StatusCode);
        Assert.Equal(0, (await client.GetFromJsonAsync<ExamStatus>("/api/speaking/exam/status"))!.ExamsLeft);

        // A new Vietnam day gives the tests back.
        factory.Clock.Now = factory.Clock.Now.AddMinutes(20);
        Assert.Equal(10, (await Start(client, "full")).Questions);
    }
}
