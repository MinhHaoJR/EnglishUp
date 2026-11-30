using System.Text.Json;

namespace EnglishUp.Api;

/// <summary>A voice the learner can pick, with the name the app shows in each language.</summary>
public record VoiceOption(string Id, string Vi, string En);

/// <summary>
/// Tom's voice on a deployed server, where VieNeu does not fit (it needs about 1.7 GB of RAM): Gemini's speech model
/// reads the whole answer, Vietnamese and English alike, and streams 16-bit mono PCM at 24 kHz, the format the app
/// already plays for VieNeu. Chosen with Tts:Provider = gemini; uses the Gemini keys the API already has.
/// </summary>
public sealed class GeminiVoice(HttpClient http, IConfiguration config, ILogger<GeminiVoice> log) : IVoiceStream
{
    /// <summary>One male and one female prebuilt voice until listening tests pick others (Tts:Gemini:Voices).</summary>
    private static readonly VoiceOption[] DefaultVoices =
    [
        new("Charon", "Giọng nam", "Male voice"),
        new("Kore", "Giọng nữ", "Female voice"),
    ];

    public string Model => config["Gemini:VoiceModel"] ?? "gemini-3.8-flash-tts";
    public bool Ready => Gemini.Keys(config).Count > 0;

    /// <summary>Gemini's voices are native English voices that also read Vietnamese.</summary>
    public bool English => true;
    public int SampleRate => 24000;

    public IReadOnlyList<VoiceOption> Options =>
        config.GetSection("Tts:Gemini:Voices").Get<VoiceOption[]>() is { Length: > 0 } custom ? custom : DefaultVoices;

    public IReadOnlyList<string> Voices => [.. Options.Select(v => v.Id)];

    /// <summary>Nothing to wake: the model runs at Google.</summary>
    public void Warm() { }

    public async Task<Stream?> OpenAsync(string text, string voice, CancellationToken cancel)
    {
        try
        {
            var response = await Gemini.OpenStreamAsync(http, config, Model, Body(text, voice), cancel);
            return new SseAudioStream(response);
        }
        catch (HttpRequestException e)
        {
            // Quota used up or Gemini down: the app reads with the browser's voices instead.
            log.LogWarning(e, "Gemini could not read the answer aloud");
            return null;
        }
    }

    public static object Body(string text, string voice) => new
    {
        contents = new[] { new { parts = new[] { new { text } } } },
        generationConfig = new
        {
            responseModalities = new[] { "AUDIO" },
            speechConfig = new { voiceConfig = new { prebuiltVoiceConfig = new { voiceName = voice } } },
        },
    };

    /// <summary>
    /// The audio inside Gemini's server-sent events: each `data:` line is a JSON piece whose parts carry base64 PCM in
    /// inlineData. Reading this stream yields the raw PCM bytes in order; disposing it closes the call to Gemini.
    /// </summary>
    public sealed class SseAudioStream(HttpResponseMessage response) : Stream
    {
        private StreamReader? reader;
        private byte[] pending = [];
        private int offset;

        public override bool CanRead => true;
        public override bool CanSeek => false;
        public override bool CanWrite => false;
        public override long Length => throw new NotSupportedException();
        public override long Position { get => throw new NotSupportedException(); set => throw new NotSupportedException(); }
        public override void Flush() { }
        public override long Seek(long o, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int o, int count) => throw new NotSupportedException();

        public override int Read(byte[] buffer, int o, int count) =>
            ReadAsync(buffer.AsMemory(o, count)).AsTask().GetAwaiter().GetResult();

        public override async ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancel = default)
        {
            while (offset >= pending.Length)
            {
                reader ??= new StreamReader(await response.Content.ReadAsStreamAsync(cancel));
                var line = await reader.ReadLineAsync(cancel);
                if (line is null) return 0;
                if (!line.StartsWith("data:", StringComparison.Ordinal)) continue;
                pending = AudioIn(line.AsSpan(5).Trim().ToString());
                offset = 0;
            }
            var n = Math.Min(buffer.Length, pending.Length - offset);
            pending.AsMemory(offset, n).CopyTo(buffer);
            offset += n;
            return n;
        }

        /// <summary>The PCM bytes in one event; empty when the piece carries no audio.</summary>
        public static byte[] AudioIn(string json)
        {
            try
            {
                using var doc = JsonDocument.Parse(json);
                using var audio = new MemoryStream();
                if (!doc.RootElement.TryGetProperty("candidates", out var candidates)) return [];
                foreach (var candidate in candidates.EnumerateArray())
                {
                    if (!candidate.TryGetProperty("content", out var content)
                        || !content.TryGetProperty("parts", out var parts)) continue;
                    foreach (var part in parts.EnumerateArray())
                        if (part.TryGetProperty("inlineData", out var inline)
                            && inline.TryGetProperty("data", out var data) && data.GetString() is { } base64)
                            audio.Write(Convert.FromBase64String(base64));
                }
                return audio.ToArray();
            }
            catch (Exception e) when (e is JsonException or FormatException or InvalidOperationException)
            {
                return [];
            }
        }

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                reader?.Dispose();
                response.Dispose();
            }
            base.Dispose(disposing);
        }
    }
}

/// <summary>No server voice (Tts:Provider = none): the app reads with the browser's voices.</summary>
public sealed class NoVoice : IVoiceStream
{
    public bool Ready => false;
    public IReadOnlyList<string> Voices => [];
    public int SampleRate => 24000;
    public Task<Stream?> OpenAsync(string text, string voice, CancellationToken cancel) => Task.FromResult<Stream?>(null);
    public void Warm() { }
}
