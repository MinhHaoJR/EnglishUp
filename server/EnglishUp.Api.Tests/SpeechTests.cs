using System.Net;
using System.Net.Http.Json;
using System.Text.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace EnglishUp.Api.Tests;

/// <summary>Stands in for Piper: "fail" makes it fail, anything else becomes a tiny WAV.</summary>
public class FakeSpeech(bool ready) : ISpeechEngine
{
    public List<string> Spoken { get; } = [];
    public bool Ready => ready;

    public Task<byte[]?> SpeakAsync(string text, CancellationToken cancel)
    {
        Spoken.Add(text);
        return Task.FromResult(text == "fail" ? null : PiperSpeech.Wav([1, 0, 2, 0], 22050));
    }
}

/// <summary>Stands in for the VieNeu voice: streams the text's UTF-8 bytes as "audio"; "fail" is refused.</summary>
public class FakeVoiceStream(bool ready) : IVoiceStream
{
    public List<(string Text, string Voice)> Read { get; } = [];
    public bool Ready => ready;
    public IReadOnlyList<string> Voices { get; } = ["Hải Đăng", "Quỳnh Anh"];
    public int SampleRate => 24000;

    public int Warmed { get; private set; }
    public void Warm() => Warmed++;

    public Task<Stream?> OpenAsync(string text, string voice, CancellationToken cancel)
    {
        Read.Add((text, voice));
        return Task.FromResult<Stream?>(text == "fail" ? null : new MemoryStream(System.Text.Encoding.UTF8.GetBytes(text)));
    }
}

public class SpeechFactory(bool ready, int perMinute = 1000, bool streaming = false) : ApiFactory
{
    public FakeSpeech Engine { get; } = new(ready);
    public FakeVoiceStream Stream { get; } = new(streaming);

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        base.ConfigureWebHost(builder);
        builder.UseSetting("RateLimits:SpeechRequestsPerMinute", perMinute.ToString());
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<ISpeechEngine>();
            services.AddSingleton<ISpeechEngine>(Engine);
            services.RemoveAll<IVoiceStream>();
            services.AddSingleton<IVoiceStream>(Stream);
        });
    }
}

public class SpeechTests
{
    private static Task<HttpResponseMessage> Speak(HttpClient client, string? text) =>
        client.PostAsJsonAsync("/api/tts", new { text });

    [Fact]
    public async Task StatusTellsTheAppWhetherTheServerCanReadVietnamese()
    {
        using var on = new SpeechFactory(ready: true);
        using var off = new SpeechFactory(ready: false);
        var ready = await on.CreateClient().GetFromJsonAsync<JsonElement>("/api/tts/status");
        var missing = await off.CreateClient().GetFromJsonAsync<JsonElement>("/api/tts/status");
        Assert.True(ready.GetProperty("vi").GetBoolean());
        Assert.False(missing.GetProperty("vi").GetBoolean());
    }

    [Fact]
    public async Task ReadsVietnameseAsAWavThatIsNeverCached()
    {
        using var factory = new SpeechFactory(ready: true);
        var client = await factory.SignedInClient();

        var response = await Speak(client, "  là thói quen hằng ngày.  ");

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("audio/wav", response.Content.Headers.ContentType?.MediaType);
        Assert.Contains("no-store", response.Headers.CacheControl?.ToString());
        var wav = await response.Content.ReadAsByteArrayAsync();
        Assert.Equal("RIFF"u8.ToArray(), wav[..4]);
        Assert.Equal(48, wav.Length);
        Assert.Equal(["là thói quen hằng ngày."], factory.Engine.Spoken);
    }

    [Fact]
    public async Task OnlySignedInLearnersMayUseTheServerVoice()
    {
        using var factory = new SpeechFactory(ready: true);
        var response = await Speak(factory.CreateClient(), "Xin chào.");
        Assert.Equal(HttpStatusCode.Unauthorized, response.StatusCode);
        Assert.Empty(factory.Engine.Spoken);
    }

    [Fact]
    public async Task RefusesEmptyOrOverlongTextAndExplainsAMissingOrFailingVoice()
    {
        using var factory = new SpeechFactory(ready: true);
        var client = await factory.SignedInClient();
        Assert.Equal(HttpStatusCode.BadRequest, (await Speak(client, "   ")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Speak(client, new string('a', Speech.MaxLength + 1))).StatusCode);
        Assert.Equal(HttpStatusCode.ServiceUnavailable, (await Speak(client, "fail")).StatusCode);

        using var off = new SpeechFactory(ready: false);
        var offClient = await off.SignedInClient();
        Assert.Equal(HttpStatusCode.NotFound, (await Speak(offClient, "Xin chào.")).StatusCode);
        Assert.Empty(off.Engine.Spoken);
    }

    [Fact]
    public async Task EachLearnerHasALimitPerMinute()
    {
        using var factory = new SpeechFactory(ready: true, perMinute: 2);
        var client = await factory.SignedInClient();
        Assert.Equal(HttpStatusCode.OK, (await Speak(client, "Một.")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Speak(client, "Hai.")).StatusCode);
        Assert.Equal(HttpStatusCode.TooManyRequests, (await Speak(client, "Ba.")).StatusCode);
    }

    [Fact]
    public async Task StatusListsTheStreamingVoiceOnlyWhenItRuns()
    {
        using var both = new SpeechFactory(ready: false, streaming: true);
        var status = await both.CreateClient().GetFromJsonAsync<JsonElement>("/api/tts/status");
        Assert.True(status.GetProperty("vi").GetBoolean());
        Assert.False(status.GetProperty("piper").GetBoolean());
        Assert.True(status.GetProperty("mixed").GetBoolean());
        Assert.Equal(["Hải Đăng", "Quỳnh Anh"], status.GetProperty("voices").EnumerateArray().Select(v => v.GetString()));
        // VieNeu is a Vietnamese voice: English-only texts such as the examiner's questions use the browser's voice.
        Assert.False(status.GetProperty("english").GetBoolean());

        using var none = new SpeechFactory(ready: true);
        var piperOnly = await none.CreateClient().GetFromJsonAsync<JsonElement>("/api/tts/status");
        Assert.True(piperOnly.GetProperty("piper").GetBoolean());
        Assert.False(piperOnly.GetProperty("mixed").GetBoolean());
        Assert.Empty(piperOnly.GetProperty("voices").EnumerateArray());
    }

    [Fact]
    public async Task StreamsAWholeMixedAnswerWithTheChosenVoice()
    {
        using var factory = new SpeechFactory(ready: false, streaming: true);
        var client = await factory.SignedInClient();
        const string answer = "Routine là thói quen. She follows a morning routine.";

        var response = await client.PostAsJsonAsync("/api/tts/stream", new { text = $"  {answer} ", voice = "Quỳnh Anh" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal("audio/pcm", response.Content.Headers.ContentType?.MediaType);
        Assert.Equal("24000", response.Headers.GetValues("X-Sample-Rate").Single());
        Assert.Contains("no-store", response.Headers.CacheControl?.ToString());
        Assert.Equal(answer, await response.Content.ReadAsStringAsync());
        Assert.Equal([(answer, "Quỳnh Anh")], factory.Stream.Read);

        // Without a voice the first one (Hải Đăng) reads.
        await client.PostAsJsonAsync("/api/tts/stream", new { text = "Xin chào." });
        Assert.Equal("Hải Đăng", factory.Stream.Read[^1].Voice);
    }

    [Fact]
    public async Task StreamRefusesUnknownVoicesLongTextStrangersAndAMissingVoice()
    {
        using var factory = new SpeechFactory(ready: false, streaming: true);
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await factory.CreateClient().PostAsJsonAsync("/api/tts/stream", new { text = "Xin chào." })).StatusCode);
        var client = await factory.SignedInClient();
        Assert.Equal(HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync("/api/tts/stream", new { text = "Xin chào.", voice = "Ai đó" })).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest,
            (await client.PostAsJsonAsync("/api/tts/stream", new { text = new string('a', Speech.MaxStreamLength + 1) })).StatusCode);
        Assert.Equal(HttpStatusCode.ServiceUnavailable,
            (await client.PostAsJsonAsync("/api/tts/stream", new { text = "fail" })).StatusCode);
        Assert.Single(factory.Stream.Read);

        using var off = new SpeechFactory(ready: true);
        var offClient = await off.SignedInClient();
        Assert.Equal(HttpStatusCode.NotFound,
            (await offClient.PostAsJsonAsync("/api/tts/stream", new { text = "Xin chào." })).StatusCode);
    }

    [Fact]
    public async Task AskingTomWakesTheVoiceSoTheAnswerIsReadWithoutAStutter()
    {
        using var factory = new SpeechFactory(ready: false, streaming: true);
        var client = await factory.SignedInClient();
        Assert.Equal(0, factory.Stream.Warmed);

        var response = await client.PostAsJsonAsync("/api/assistant/ask", new { question = "Routine là gì?" });

        Assert.Equal(HttpStatusCode.OK, response.StatusCode);
        Assert.Equal(1, factory.Stream.Warmed);
    }

    [Fact]
    public async Task TheRequestToThePythonVoiceHasALengthNotAChunkedBody()
    {
        // Python's http.server reads only a Content-Length body; a chunked one arrived empty and was refused.
        using var request = VieNeuVoice.SpeakRequest(new Uri("http://127.0.0.1:5091/"), "Routine là thói quen.", "Hải Đăng");
        Assert.Equal("http://127.0.0.1:5091/speak", request.RequestUri?.ToString());
        var body = await request.Content!.ReadAsStringAsync();
        Assert.Equal(System.Text.Encoding.UTF8.GetByteCount(body), request.Content.Headers.ContentLength);
        var json = JsonDocument.Parse(body).RootElement;
        Assert.Equal("Routine là thói quen.", json.GetProperty("text").GetString());
        Assert.Equal("Hải Đăng", json.GetProperty("voice").GetString());
    }

    [Fact]
    public void WavHeaderDescribesSixteenBitMonoAtTheVoiceRate()
    {
        var wav = PiperSpeech.Wav(new byte[100], 22050);
        Assert.Equal(144, wav.Length);
        Assert.Equal(136, BitConverter.ToInt32(wav, 4));
        Assert.Equal(1, BitConverter.ToInt16(wav, 22));
        Assert.Equal(22050, BitConverter.ToInt32(wav, 24));
        Assert.Equal(44100, BitConverter.ToInt32(wav, 28));
        Assert.Equal(16, BitConverter.ToInt16(wav, 34));
        Assert.Equal(100, BitConverter.ToInt32(wav, 40));
    }
}
