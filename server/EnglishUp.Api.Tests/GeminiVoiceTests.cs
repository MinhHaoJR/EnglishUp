using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.Logging.Abstractions;

namespace EnglishUp.Api.Tests;

/// <summary>Gemini's speech voice for deployed servers, tested without calling Gemini.</summary>
public class GeminiVoiceTests
{
    private static string Event(params byte[][] pieces) =>
        "data: " + JsonSerializer.Serialize(new
        {
            candidates = new[]
            {
                new
                {
                    content = new
                    {
                        parts = pieces.Select(p => new { inlineData = new { mimeType = "audio/L16;codec=pcm;rate=24000", data = Convert.ToBase64String(p) } }),
                    },
                },
            },
        });

    [Fact]
    public async Task ReadsThePcmOutOfGeminisEventsInOrder()
    {
        var body = string.Join("\n", Event([1, 2, 3, 4]), "", ": keep-alive", Event([5, 6], [7, 8]), "",
            "data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"no audio\"}]}}]}", "", "data: not json", "");
        using var response = new HttpResponseMessage(HttpStatusCode.OK) { Content = new StringContent(body, Encoding.UTF8) };
        await using var audio = new GeminiVoice.SseAudioStream(response);

        using var all = new MemoryStream();
        var small = new byte[3];
        int read;
        while ((read = await audio.ReadAsync(small)) > 0) all.Write(small, 0, read);

        Assert.Equal([1, 2, 3, 4, 5, 6, 7, 8], all.ToArray());
    }

    [Fact]
    public void AsksForAudioInTheChosenVoice()
    {
        var json = JsonSerializer.SerializeToElement(GeminiVoice.Body("Routine là thói quen.", "Kore"));
        Assert.Equal("Routine là thói quen.", json.GetProperty("contents")[0].GetProperty("parts")[0].GetProperty("text").GetString());
        var config = json.GetProperty("generationConfig");
        Assert.Equal("AUDIO", config.GetProperty("responseModalities")[0].GetString());
        Assert.Equal("Kore", config.GetProperty("speechConfig").GetProperty("voiceConfig")
            .GetProperty("prebuiltVoiceConfig").GetProperty("voiceName").GetString());
    }

    private sealed class ProviderFactory(string provider, string? key = "test-key") : ApiFactory
    {
        protected override void ConfigureWebHost(IWebHostBuilder builder)
        {
            base.ConfigureWebHost(builder);
            builder.UseSetting("Tts:Provider", provider);
            builder.UseSetting("Gemini:ApiKey", key ?? "");
        }
    }

    [Fact]
    public async Task TheProviderSettingPicksTomsVoiceAndTheStatusNamesTheVoices()
    {
        using var gemini = new ProviderFactory("gemini");
        Assert.IsType<GeminiVoice>(gemini.Services.GetRequiredService<IVoiceStream>());
        var status = await gemini.CreateClient().GetFromJsonAsync<JsonElement>("/api/tts/status");
        Assert.True(status.GetProperty("mixed").GetBoolean());
        Assert.Equal(["Charon", "Kore"], status.GetProperty("voices").EnumerateArray().Select(v => v.GetString()));
        // Gemini's voices are native English, so the speaking test's examiner reads its questions with them.
        Assert.True(status.GetProperty("english").GetBoolean());
        var first = status.GetProperty("voiceOptions")[0];
        Assert.Equal("Charon", first.GetProperty("id").GetString());
        Assert.Equal("Giọng nam", first.GetProperty("vi").GetString());
        Assert.Equal("Male voice", first.GetProperty("en").GetString());

        // Without a Gemini key the deployed voice is off, so the app reads with the browser's voices.
        using var noKey = new ProviderFactory("gemini", key: null);
        Assert.False((await noKey.CreateClient().GetFromJsonAsync<JsonElement>("/api/tts/status")).GetProperty("mixed").GetBoolean());

        using var none = new ProviderFactory("none");
        Assert.IsType<NoVoice>(none.Services.GetRequiredService<IVoiceStream>());

        using var local = new ProviderFactory("vieneu");
        Assert.IsType<VieNeuVoice>(local.Services.GetRequiredService<IVoiceStream>());
    }

    private sealed class ModelRouteHandler(Func<string, HttpResponseMessage> respond) : HttpMessageHandler
    {
        public List<string> TriedModels { get; } = [];

        protected override Task<HttpResponseMessage> SendAsync(HttpRequestMessage request, CancellationToken ct)
        {
            var path = request.RequestUri!.AbsolutePath;
            var modelStart = path.IndexOf("/models/", StringComparison.Ordinal) + "/models/".Length;
            var colon = path.IndexOf(':', modelStart);
            var model = path[modelStart..colon];
            TriedModels.Add(model);
            return Task.FromResult(respond(model));
        }
    }

    private static IConfiguration VoiceConfig(params (string Key, string Value)[] pairs) =>
        new ConfigurationBuilder().AddInMemoryCollection(pairs.Select(p => KeyValuePair.Create(p.Key, (string?)p.Value)))
            .Build();

    [Fact]
    public void ModelsListHonorsCommaSeparatedListAndLegacySingleOverride()
    {
        var defaults = new GeminiVoice(new HttpClient(), VoiceConfig(("Gemini:ApiKey", "test-key")),
            NullLogger<GeminiVoice>.Instance);
        Assert.Equal([
            "gemini-3.8-flash-tts",
            "gemini-3.8-flash-lite-tts",
            "gemini-3.1-flash-tts-preview",
            "gemini-2.5-flash-preview-tts",
        ], defaults.Models);
        Assert.Equal("gemini-3.8-flash-tts", defaults.Model);

        var single = new GeminiVoice(new HttpClient(),
            VoiceConfig(("Gemini:ApiKey", "test-key"), ("Gemini:VoiceModel", "gemini-3.1-flash-tts-preview")),
            NullLogger<GeminiVoice>.Instance);
        Assert.Equal("gemini-3.1-flash-tts-preview", single.Model);
        Assert.Equal([
            "gemini-3.1-flash-tts-preview",
            "gemini-3.8-flash-tts",
            "gemini-3.8-flash-lite-tts",
            "gemini-2.5-flash-preview-tts",
        ], single.Models);

        var list = new GeminiVoice(new HttpClient(),
            VoiceConfig(("Gemini:ApiKey", "test-key"), ("Gemini:VoiceModels", " m1 , m2 , m1 ")),
            NullLogger<GeminiVoice>.Instance);
        Assert.Equal(["m1", "m2"], list.Models);
        Assert.Equal("m1", list.Model);
    }

    [Fact]
    public async Task OpenAsyncFallsBackAcrossModelsOnQuotaOrEmptyAudioAndKeepsFirstChunk()
    {
        var handler = new ModelRouteHandler(model => model switch
        {
            "m-quota" => new HttpResponseMessage(HttpStatusCode.TooManyRequests) { Content = new StringContent("PerDay") },
            "m-empty" => new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent("data: {\"candidates\":[{\"content\":{\"parts\":[{\"text\":\"text only\"}]}}]}\n",
                    Encoding.UTF8),
            },
            _ => new HttpResponseMessage(HttpStatusCode.OK)
            {
                Content = new StringContent(Event([1, 2, 3, 4]) + "\n" + Event([5, 6]) + "\n", Encoding.UTF8),
            },
        });
        var voice = new GeminiVoice(new HttpClient(handler),
            VoiceConfig(("Gemini:ApiKey", "test-key"), ("Gemini:VoiceModels", "m-quota,m-empty,m-good")),
            NullLogger<GeminiVoice>.Instance);

        await using var stream = await voice.OpenAsync("Xin chào.", "Kore", CancellationToken.None);
        Assert.NotNull(stream);
        using var all = new MemoryStream();
        await stream.CopyToAsync(all);
        Assert.Equal([1, 2, 3, 4, 5, 6], all.ToArray());
        Assert.Equal(["m-quota", "m-empty", "m-good"], handler.TriedModels);
    }

    [Fact]
    public async Task OpenAsyncStopsEarlyWhenKeyIsRejected()
    {
        var handler = new ModelRouteHandler(_ =>
            new HttpResponseMessage(HttpStatusCode.Forbidden) { Content = new StringContent("denied") });
        var voice = new GeminiVoice(new HttpClient(handler),
            VoiceConfig(("Gemini:ApiKey", "bad-key"), ("Gemini:VoiceModels", "m1,m2")),
            NullLogger<GeminiVoice>.Instance);

        var stream = await voice.OpenAsync("Xin chào.", "Kore", CancellationToken.None);
        Assert.Null(stream);
        Assert.Equal(["m1"], handler.TriedModels);
    }
}
