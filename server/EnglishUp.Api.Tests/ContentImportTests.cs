using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using EnglishUp.Api.Data;
using Microsoft.Extensions.DependencyInjection;

namespace EnglishUp.Api.Tests;

public class FakeWordFiller : IWordFiller
{
    public string Reply { get; set; } = """{"items":[]}""";
    public bool Fail { get; set; }
    public int Calls { get; private set; }

    public Task<string> FillAsync(string system, string user, CancellationToken ct = default)
    {
        Calls++;
        if (Fail) throw new HttpRequestException("down", null, HttpStatusCode.ServiceUnavailable);
        return Task.FromResult(Reply);
    }
}

public class ContentImportTests
{
    private static object Word(string id, string word, string pos = "noun") => new
    {
        id, word, ipa = "/x/", pos, meaning = "nghĩa", definition = "a thing",
        examples = new[] { $"Here is {word}." }, level = "B1", topic = "travel",
    };

    private record Skipped(int Index, string Id, string Reason, JsonElement? Errors);
    private record Result(List<string> Added, List<Skipped> Skipped, int PendingEmbedding);

    [Fact]
    public void Keys_FollowTheSharedContract()
    {
        Assert.Equal("harbour|noun", ContentImport.Key("word", JsonSerializer.SerializeToElement(Word("a", "  The   Harbour ", "Noun"))));
        Assert.Equal(ContentImport.NormWord("to look-up"), ContentImport.NormWord("Look  up"));
        Assert.Equal("a b", ContentImport.Norm("  A   B "));
    }

    [Fact]
    public async Task Bulk_IsAdminOnly_AndLimited()
    {
        using var factory = new ApiFactory();
        var admin = await AdminTests.Learner(factory, admin: true);
        var learner = await AdminTests.Learner(factory);
        var body = new { items = new[] { Word("n-1", "nova") } };
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateClient().PostAsJsonAsync("/api/admin/content/word/bulk", body)).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await learner.PostAsJsonAsync("/api/admin/content/word/bulk", body)).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await admin.PostAsJsonAsync("/api/admin/content/word/bulk", new { items = Array.Empty<object>() })).StatusCode);
        var many = Enumerable.Range(0, 501).Select(i => Word($"m-{i}", $"w{i}")).ToArray();
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/content/word/bulk", new { items = many })).StatusCode);
    }

    [Fact]
    public async Task Bulk_AddsNewItems_AndSkipsInvalidExistingAndDuplicates()
    {
        using var factory = new ApiFactory();
        var admin = await AdminTests.Learner(factory, admin: true);
        var all = (await admin.GetFromJsonAsync<List<ContentItemDto>>("/api/content"))!.Where(c => c.Kind == "word").ToList();
        var seeded = all[0];
        var seededWord = seeded.Data.GetProperty("word").GetString()!;
        var seededPos = seeded.Data.GetProperty("pos").GetString()!;

        var items = new object[]
        {
            Word("bulk-1", "zephyrine"),
            Word("bulk-2", "quixotic"),
            Word("bulk-3", "yarrowing"),
            Word(seeded.Id, "other-word"),                 // id exists
            Word("bulk-4", seededWord, seededPos),         // word+pos exists under another id
            Word("bulk-5", "Zephyrine", "noun"),           // same key as the first item
            new { id = "bulk-6", word = "broken" },        // invalid
            Word("bulk-7", "zephyrine", "verb"),           // same word, another pos
        };
        var response = await admin.PostAsJsonAsync("/api/admin/content/word/bulk", new { items });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var result = (await response.Content.ReadFromJsonAsync<Result>(new JsonSerializerOptions(JsonSerializerDefaults.Web)))!;

        Assert.Equal(["bulk-1", "bulk-2", "bulk-3", "bulk-7"], result.Added);
        Assert.Equal(4, result.PendingEmbedding);
        Assert.Equal([(3, "exists"), (4, "exists"), (5, "duplicate"), (6, "invalid")],
            result.Skipped.Select(s => (s.Index, s.Reason)).ToList());
        Assert.NotNull(result.Skipped[3].Errors);

        var maxSeed = all.Count - 1;
        using var scope = factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
        var positions = db.ContentItems.Where(c => c.Kind == "word" && c.Id.StartsWith("bulk-")).OrderBy(c => c.Position)
            .Select(c => new { c.Id, c.Position }).ToList();
        Assert.Equal(["bulk-1", "bulk-2", "bulk-3", "bulk-7"], positions.Select(p => p.Id));
        Assert.Equal(positions[0].Position + 3, positions[3].Position);
        Assert.True(positions[0].Position > maxSeed - 1);
        Assert.Empty(db.KnowledgeChunks.Where(c => c.SourceId.StartsWith("bulk-")));

        // Sending the same batch again adds nothing.
        var again = (await (await admin.PostAsJsonAsync("/api/admin/content/word/bulk", new { items = items[..3] }))
            .Content.ReadFromJsonAsync<Result>(new JsonSerializerOptions(JsonSerializerDefaults.Web)))!;
        Assert.Empty(again.Added);
        Assert.All(again.Skipped, s => Assert.Equal("exists", s.Reason));
    }

    private static readonly JsonSerializerOptions Web = new(JsonSerializerDefaults.Web);
    private record FillItem(string Word, string Ipa, string Pos, string Meaning, string Definition, string Example, string Level);
    private record FillResult(List<FillItem> Items);

    [Fact]
    public async Task Fill_KeepsOrderAndUserFields_AndDropsBadExamples()
    {
        using var factory = new ApiFactory();
        var admin = await AdminTests.Learner(factory, admin: true);
        var learner = await AdminTests.Learner(factory);
        var filler = (FakeWordFiller)factory.Services.GetRequiredService<IWordFiller>();
        filler.Reply = """
            {"items":[
              {"word":"WRONG","ipa":"/ˈhɑːbə/","pos":"noun","meaning":"model nghĩa","definition":"a port","example":"The Harbour is calm.","level":"B1"},
              {"word":"give up","ipa":"/x/","pos":"phrasal verb","meaning":"từ bỏ","definition":"stop trying","example":"Never stop trying.","level":"Z9"}
            ]}
            """;

        Assert.Equal(HttpStatusCode.Forbidden,
            (await learner.PostAsJsonAsync("/api/admin/content/word/fill", new { items = new[] { new { word = "harbour" } } })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await admin.PostAsJsonAsync("/api/admin/content/word/fill", new { items = Array.Empty<object>() })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await admin.PostAsJsonAsync("/api/admin/content/word/fill",
            new { items = Enumerable.Range(0, 41).Select(i => new { word = $"w{i}" }).ToArray() })).StatusCode);
        Assert.Equal(0, filler.Calls);

        var response = await admin.PostAsJsonAsync("/api/admin/content/word/fill", new
        {
            items = new object[] { new { word = "harbour", meaning = "bến cảng của tôi" }, new { word = "give up" } },
        });
        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        var items = (await response.Content.ReadFromJsonAsync<FillResult>(Web))!.Items;
        Assert.Equal(2, items.Count);
        Assert.Equal("harbour", items[0].Word);
        Assert.Equal("bến cảng của tôi", items[0].Meaning);
        Assert.Equal("The Harbour is calm.", items[0].Example);
        Assert.Equal("B1", items[0].Level);
        Assert.Equal("give up", items[1].Word);
        Assert.Equal("", items[1].Ipa);
        Assert.Equal("", items[1].Example);
        Assert.Equal("", items[1].Level);
        Assert.Equal(1, filler.Calls);
    }

    [Fact]
    public async Task Fill_Answers503_WhenTheModelFails_And502OnUnreadableReply()
    {
        using var factory = new ApiFactory();
        var admin = await AdminTests.Learner(factory, admin: true);
        var filler = (FakeWordFiller)factory.Services.GetRequiredService<IWordFiller>();
        var body = new { items = new[] { new { word = "harbour" } } };
        filler.Fail = true;
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await admin.PostAsJsonAsync("/api/admin/content/word/fill", body)).StatusCode);
        filler.Fail = false;
        filler.Reply = "not json";
        Assert.Equal(HttpStatusCode.BadGateway, (await admin.PostAsJsonAsync("/api/admin/content/word/fill", body)).StatusCode);
    }
}
