using System.Net;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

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
}
