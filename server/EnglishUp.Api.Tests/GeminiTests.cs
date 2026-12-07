using System.Net;
using Microsoft.Extensions.Configuration;

namespace EnglishUp.Api.Tests;

/// <summary>
/// Answers per key: a key listed as limited gets 429, one in <see cref="Failing"/> gets that error, any other gets an
/// empty JSON object.
/// </summary>
public class KeyedHandler(Dictionary<string, string> limited) : HttpMessageHandler
{
    public List<string> Seen { get; } = [];
    /// <summary>The request bodies, in the order they were sent.</summary>
    public List<string> Sent { get; } = [];
    public List<Uri?> Uris { get; } = [];
    public List<string?> ProxySecrets { get; } = [];
    public Dictionary<string, (HttpStatusCode Status, string Body)> Failing { get; } = [];

    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        var key = request.Headers.GetValues("x-goog-api-key").Single();
        Seen.Add(key);
        Sent.Add(await request.Content!.ReadAsStringAsync(ct));
        Uris.Add(request.RequestUri);
        ProxySecrets.Add(request.Headers.TryGetValues("x-gemini-proxy-secret", out var s) ? s.Single() : null);
        var (status, body) = limited.TryGetValue(key, out var quota) ? (HttpStatusCode.TooManyRequests, quota)
            : Failing.TryGetValue(key, out var failure) ? failure
            : (HttpStatusCode.OK, "{}");
        return new HttpResponseMessage(status) { Content = new StringContent(body) };
    }
}

/// <summary>Never answers, so only a timeout or the caller's cancellation ends the request.</summary>
public class SilentHandler : HttpMessageHandler
{
    protected override async Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
    {
        await Task.Delay(Timeout.Infinite, ct);
        throw new InvalidOperationException("unreachable");
    }
}

public class GeminiTests
{
    private static IConfiguration Config(params (string, string)[] pairs) =>
        new ConfigurationBuilder().AddInMemoryCollection(pairs.Select(p => KeyValuePair.Create(p.Item1, (string?)p.Item2)))
            .Build();

    private static readonly IConfiguration TwoKeys = Config(("Gemini:ApiKey", "first"), ("Gemini:ApiKeys:0", "second"));

    [Fact]
    public void Keys_ListsTheMainKeyThenBackups_WithoutBlanksOrRepeats()
    {
        var config = Config(("Gemini:ApiKey", "\"first\""), ("Gemini:ApiKeys:0", " 'second' "), ("Gemini:ApiKeys:1", "first"),
            ("Gemini:ApiKeys:2", ""));
        Assert.Equal(["first", "second"], Gemini.Keys(config));
        Assert.Empty(Gemini.Keys(Config()));
    }

    [Fact]
    public async Task PostAsync_MovesToTheBackupKey_WhenAKeyIsRateLimited()
    {
        var handler = new KeyedHandler(new() { ["first"] = "PerDay" });
        await Gemini.PostAsync<object>(new HttpClient(handler), TwoKeys, "m", "generateContent", new { }, default);
        Assert.Equal("second", handler.Seen.Last());
    }

    [Fact]
    public async Task PostAsync_ThrowsDailyQuota_OnlyWhenEveryKeyIsUsedUpForTheDay()
    {
        var daily = new KeyedHandler(new() { ["first"] = "PerDay", ["second"] = "PerDay" });
        await Assert.ThrowsAsync<DailyQuotaException>(() =>
            Gemini.PostAsync<object>(new HttpClient(daily), TwoKeys, "m", "generateContent", new { }, default));
        Assert.Equal(2, daily.Seen.Count);

        var minute = new KeyedHandler(new() { ["first"] = "PerDay", ["second"] = "PerMinute" });
        var e = await Assert.ThrowsAsync<HttpRequestException>(() =>
            Gemini.PostAsync<object>(new HttpClient(minute), TwoKeys, "m", "generateContent", new { }, default));
        Assert.IsNotType<DailyQuotaException>(e);
        Assert.Equal(HttpStatusCode.TooManyRequests, e.StatusCode);
    }

    private static Task<object> Post(KeyedHandler handler) =>
        Gemini.PostAsync<object>(new HttpClient(handler), TwoKeys, "m", "generateContent", new { }, default);

    [Theory]
    [InlineData(HttpStatusCode.Unauthorized, "{}")]
    [InlineData(HttpStatusCode.Forbidden, "{}")]
    [InlineData(HttpStatusCode.BadRequest, """{ "error": { "details": [ { "reason": "API_KEY_INVALID" } ] } }""")]
    [InlineData(HttpStatusCode.BadRequest, """{ "error": { "status": "INVALID_ARGUMENT", "message": "API key expired. Please renew the API key." } }""")]
    public async Task PostAsync_MovesPastARefusedKey_WhicheverKeyIsCurrent(HttpStatusCode status, string body)
    {
        foreach (var bad in new[] { "first", "second" })
        {
            var handler = new KeyedHandler([]) { Failing = { [bad] = (status, body) } };
            await Post(handler);
            await Post(handler);
        }
    }

    [Fact]
    public async Task PostAsync_UsesARecoveredKeyAgain_AfterTheBackupWasRefused()
    {
        var limited = new Dictionary<string, string> { ["first"] = "PerMinute" };
        var handler = new KeyedHandler(limited) { Failing = { ["second"] = (HttpStatusCode.Forbidden, "{}") } };
        var e = await Assert.ThrowsAsync<HttpRequestException>(() => Post(handler));
        Assert.Equal(HttpStatusCode.TooManyRequests, e.StatusCode);

        limited.Clear();
        await Post(handler);
        Assert.Equal("first", handler.Seen.Last());
    }

    [Fact]
    public async Task PostAsync_ReportsTheRefusal_WhenEveryKeyIsRefused()
    {
        var handler = new KeyedHandler([])
        {
            Failing =
            {
                ["first"] = (HttpStatusCode.Forbidden, """{ "error": { "status": "PERMISSION_DENIED", "message": "API disabled." } }"""),
                ["second"] = (HttpStatusCode.Forbidden, """{ "error": { "status": "PERMISSION_DENIED", "message": "Key AIzaSecret123 blocked." } }"""),
            },
        };
        var e = await Assert.ThrowsAsync<HttpRequestException>(() => Post(handler));
        Assert.Equal(HttpStatusCode.Forbidden, e.StatusCode);
        Assert.Contains("PERMISSION_DENIED", e.Message);
        Assert.DoesNotContain("AIzaSecret", e.Message);
        Assert.Equal(2, handler.Seen.Count);
    }

    [Fact]
    public async Task PostAsync_DoesNotTryAnotherKey_ForABadRequest()
    {
        var failure = (HttpStatusCode.BadRequest, """{ "error": { "message": "Invalid JSON payload" } }""");
        var handler = new KeyedHandler([]) { Failing = { ["first"] = failure, ["second"] = failure } };
        await Assert.ThrowsAsync<HttpRequestException>(() => Post(handler));
        Assert.Single(handler.Seen);
    }

    [Fact]
    public async Task PostAsync_ReportsItsOwnTimeoutAsASpentCall()
    {
        var http = new HttpClient(new SilentHandler()) { Timeout = TimeSpan.FromMilliseconds(50) };
        var e = await Assert.ThrowsAsync<SpentCallException>(() =>
            Gemini.PostAsync<object>(http, TwoKeys, "m", "generateContent", new { }, default));
        Assert.Equal(HttpStatusCode.GatewayTimeout, e.StatusCode);
    }

    [Fact]
    public async Task PostAsync_LeavesTheCallersCancellationAlone()
    {
        using var cancel = new CancellationTokenSource(TimeSpan.FromMilliseconds(50));
        await Assert.ThrowsAnyAsync<OperationCanceledException>(() => Gemini.PostAsync<object>(
            new HttpClient(new SilentHandler()), TwoKeys, "m", "generateContent", new { }, cancel.Token));
    }

    [Theory]
    [InlineData("<html>Bad gateway</html>")]
    [InlineData("{ \"candidates\": [")]
    [InlineData("")]
    [InlineData("null")]
    public async Task PostAsync_ReportsAnUnreadableReplyAsASpentCall(string body)
    {
        var reply = (HttpStatusCode.OK, body);
        var handler = new KeyedHandler([]) { Failing = { ["first"] = reply, ["second"] = reply } };
        var e = await Assert.ThrowsAsync<SpentCallException>(() => Post(handler));
        Assert.Equal(HttpStatusCode.BadGateway, e.StatusCode);
        // Gemini took the call, so another key is not asked to do it again.
        Assert.Single(handler.Seen);
    }

    [Fact]
    public async Task PostAsync_UsesConfiguredBaseUrlAndProxySecret_OnlyWhenRelaying()
    {
        var direct = new KeyedHandler([]);
        await Gemini.PostAsync<object>(new HttpClient(direct),
            Config(("Gemini:ApiKey", "first"), ("Gemini:ProxySecret", "should-not-leak")),
            "gemini-3.5-flash-lite", "generateContent", new { }, default);
        Assert.Equal("https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent",
            direct.Uris.Single()!.ToString());
        Assert.Null(direct.ProxySecrets.Single());

        var relayed = new KeyedHandler([]);
        await Gemini.PostAsync<object>(new HttpClient(relayed),
            Config(
                ("Gemini:ApiKey", "first"),
                ("Gemini:BaseUrl", "\"https://englishup-rose.vercel.app/api/gemini/\""),
                ("Gemini:ProxySecret", " 'secret-123' ")),
            "gemini-embedding-2", "batchEmbedContents", new { }, default);
        Assert.Equal("https://englishup-rose.vercel.app/api/gemini/v1beta/models/gemini-embedding-2:batchEmbedContents",
            relayed.Uris.Single()!.ToString());
        Assert.Equal("secret-123", relayed.ProxySecrets.Single());

        Assert.Throws<InvalidOperationException>(() =>
            Gemini.BaseUrl(Config(("Gemini:BaseUrl", "ftp://bad.example"))));
    }
}
