using System.Runtime.InteropServices;
using System.Security.Claims;
using System.Text;
using System.Text.Json;
using System.Threading.RateLimiting;
using Microsoft.ML.OnnxRuntime;
using Microsoft.ML.OnnxRuntime.Tensors;

namespace EnglishUp.Api;

/// <summary>Turns Vietnamese text into speech on the server, for devices that have no Vietnamese voice of their own.</summary>
public interface ISpeechEngine
{
    /// <summary>True when the engine and its Vietnamese voice are installed.</summary>
    bool Ready { get; }

    /// <summary>A mono 16-bit WAV of the text, or null when the engine failed or ran out of time.</summary>
    Task<byte[]?> SpeakAsync(string text, CancellationToken cancel);
}

/// <summary>
/// Reads Vietnamese with a Piper voice (open-source, offline): espeak-ng turns the text into phonemes and ONNX Runtime
/// runs the voice model, which stays loaded after the first request, so each sentence takes a fraction of a second.
/// The model and Piper's espeak-ng build live in server/tools/piper (downloaded, not in git); Tts:PiperFolder and
/// Tts:VietnameseModel point elsewhere. Same steps as Piper's own program: one inference per sentence, 0.2 s between.
/// </summary>
public sealed partial class PiperSpeech : ISpeechEngine, IDisposable
{
    private const int MaxRunning = 2;
    private const float SentenceSilenceSeconds = 0.2f;

    // espeak-ng flags (speak_lib.h and translate.h).
    private const int AudioOutputSynchronous = 2;
    private const int CharsAuto = 0;
    private const int PhonemesIpa = 2;
    private const int ClauseTypeSentence = 0x00080000;
    private const int ClausePeriod = 40 | 0x00000000 | ClauseTypeSentence;
    private const int ClauseQuestion = 40 | 0x00002000 | ClauseTypeSentence;
    private const int ClauseExclamation = 45 | 0x00003000 | ClauseTypeSentence;
    private const int ClauseComma = 20 | 0x00001000 | 0x00040000;
    private const int ClauseColon = 30 | 0x00000000 | 0x00040000;
    private const int ClauseSemicolon = 30 | 0x00001000 | 0x00040000;

    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate int InitializeFn(int output, int bufferLength, IntPtr path, int options);

    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate int SetVoiceFn(IntPtr name);

    [UnmanagedFunctionPointer(CallingConvention.Cdecl)]
    private delegate IntPtr ToPhonemesFn(ref IntPtr text, int textMode, int phonemeMode, out int terminator);

    private sealed record Voice(
        InferenceSession Session, ToPhonemesFn ToPhonemes, Dictionary<int, long[]> Ids, int SampleRate,
        float NoiseScale, float LengthScale, float NoiseW, bool HasSpeaker);

    private readonly string folder;
    private readonly string model;
    private readonly ILogger<PiperSpeech> log;
    private readonly SemaphoreSlim running = new(MaxRunning);
    // espeak-ng keeps global state, so one phonemizer call at a time.
    private readonly Lock espeak = new();
    private readonly Lazy<Voice?> voice;

    public PiperSpeech(IConfiguration config, IHostEnvironment env, ILogger<PiperSpeech> log)
    {
        this.log = log;
        folder = config["Tts:PiperFolder"]
            ?? Path.GetFullPath(Path.Combine(env.ContentRootPath, "..", "tools", "piper"));
        model = config["Tts:VietnameseModel"] ?? Path.Combine(folder, "vi_VN-vais1000-medium.onnx");
        voice = new Lazy<Voice?>(Load, LazyThreadSafetyMode.ExecutionAndPublication);
    }

    private string EspeakLibrary => Path.Combine(folder,
        OperatingSystem.IsWindows() ? "espeak-ng.dll" : OperatingSystem.IsMacOS() ? "libespeak-ng.dylib" : "libespeak-ng.so");

    public bool Ready =>
        File.Exists(model) && File.Exists(model + ".json") && File.Exists(EspeakLibrary)
        && Directory.Exists(Path.Combine(folder, "espeak-ng-data"))
        && (!voice.IsValueCreated || voice.Value is not null);

    public async Task<byte[]?> SpeakAsync(string text, CancellationToken cancel)
    {
        try
        {
            await running.WaitAsync(cancel);
        }
        catch (OperationCanceledException)
        {
            return null;
        }
        try
        {
            return await Task.Run(() => Synthesize(text, cancel), cancel);
        }
        catch (OperationCanceledException)
        {
            return null;
        }
        finally
        {
            running.Release();
        }
    }

    private byte[]? Synthesize(string text, CancellationToken cancel)
    {
        if (voice.Value is not { } v) return null;
        var sentences = Phonemize(v, text);
        var pcm = new List<short>();
        var silence = (int)(v.SampleRate * SentenceSilenceSeconds);
        foreach (var sentence in sentences)
        {
            cancel.ThrowIfCancellationRequested();
            var ids = new List<long>();
            Add(ids, v.Ids, '^');
            Add(ids, v.Ids, '_');
            foreach (var phoneme in sentence)
            {
                // A phoneme the voice never learned is left out, as Piper does.
                if (!v.Ids.ContainsKey(phoneme)) continue;
                Add(ids, v.Ids, phoneme);
                Add(ids, v.Ids, '_');
            }
            Add(ids, v.Ids, '$');
            if (ids.Count <= 3) continue;

            var inputs = new List<NamedOnnxValue>
            {
                NamedOnnxValue.CreateFromTensor("input", new DenseTensor<long>(ids.ToArray(), [1, ids.Count])),
                NamedOnnxValue.CreateFromTensor("input_lengths", new DenseTensor<long>(new long[] { ids.Count }, [1])),
                NamedOnnxValue.CreateFromTensor("scales",
                    new DenseTensor<float>(new[] { v.NoiseScale, v.LengthScale, v.NoiseW }, [3])),
            };
            if (v.HasSpeaker) inputs.Add(NamedOnnxValue.CreateFromTensor("sid", new DenseTensor<long>(new long[] { 0 }, [1])));
            using var results = v.Session.Run(inputs);
            var audio = results[0].AsTensor<float>().ToArray();

            // Scale to the loudest sample, as Piper does.
            var peak = 0.01f;
            foreach (var sample in audio) peak = Math.Max(peak, Math.Abs(sample));
            var scale = 32767f / peak;
            if (pcm.Count > 0) pcm.AddRange(new short[silence]);
            foreach (var sample in audio) pcm.Add((short)Math.Clamp(sample * scale, short.MinValue, short.MaxValue));
        }
        if (pcm.Count == 0) return null;
        var bytes = new byte[pcm.Count * 2];
        Buffer.BlockCopy(pcm.ToArray(), 0, bytes, 0, bytes.Length);
        return Wav(bytes, v.SampleRate);
    }

    private static void Add(List<long> ids, Dictionary<int, long[]> map, int phoneme)
    {
        if (map.TryGetValue(phoneme, out var found)) ids.AddRange(found);
    }

    /// <summary>The text as sentences of phoneme code points, with Piper's punctuation phonemes.</summary>
    private List<List<int>> Phonemize(Voice v, string text)
    {
        var sentences = new List<List<int>>();
        List<int>? sentence = null;
        var utf8 = Encoding.UTF8.GetBytes(text.ReplaceLineEndings(" ") + "\0");
        var buffer = Marshal.AllocHGlobal(utf8.Length);
        try
        {
            Marshal.Copy(utf8, 0, buffer, utf8.Length);
            var cursor = buffer;
            lock (espeak)
            {
                while (cursor != IntPtr.Zero)
                {
                    var clause = Marshal.PtrToStringUTF8(v.ToPhonemes(ref cursor, CharsAuto, PhonemesIpa, out var terminator)) ?? "";
                    // espeak marks a word it reads in another language, as "(en)ɹuːtˈiːn(vi)"; Piper drops the marks.
                    clause = LanguageMark().Replace(clause, "");
                    if (sentence is null) sentences.Add(sentence = []);
                    // Decomposed, so a mark such as a tone is its own phoneme, as in Piper.
                    foreach (var rune in clause.Normalize(NormalizationForm.FormD).EnumerateRunes()) sentence.Add(rune.Value);
                    switch (terminator & 0x000FFFFF)
                    {
                        case ClausePeriod: sentence.Add('.'); break;
                        case ClauseQuestion: sentence.Add('?'); break;
                        case ClauseExclamation: sentence.Add('!'); break;
                        case ClauseComma: sentence.Add(','); sentence.Add(' '); break;
                        case ClauseColon: sentence.Add(':'); sentence.Add(' '); break;
                        case ClauseSemicolon: sentence.Add(';'); sentence.Add(' '); break;
                    }
                    if ((terminator & ClauseTypeSentence) == ClauseTypeSentence) sentence = null;
                }
            }
        }
        finally
        {
            Marshal.FreeHGlobal(buffer);
        }
        return sentences;
    }

    private Voice? Load()
    {
        try
        {
            using var json = JsonDocument.Parse(File.ReadAllText(model + ".json"));
            var root = json.RootElement;
            var ids = new Dictionary<int, long[]>();
            foreach (var entry in root.GetProperty("phoneme_id_map").EnumerateObject())
            {
                // Only single code points can come out of the phonemizer; longer keys are never looked up.
                var runes = entry.Name.EnumerateRunes().ToArray();
                if (runes.Length == 1)
                    ids[runes[0].Value] = entry.Value.EnumerateArray().Select(id => id.GetInt64()).ToArray();
            }
            var inference = root.GetProperty("inference");
            var espeakVoice = root.TryGetProperty("espeak", out var e) ? e.GetProperty("voice").GetString() ?? "vi" : "vi";

            var library = NativeLibrary.Load(EspeakLibrary);
            var initialize = Function<InitializeFn>(library, "espeak_Initialize");
            var setVoice = Function<SetVoiceFn>(library, "espeak_SetVoiceByName");
            var toPhonemes = Function<ToPhonemesFn>(library, "espeak_TextToPhonemesWithTerminator");
            var data = Marshal.StringToCoTaskMemUTF8(Path.Combine(folder, "espeak-ng-data"));
            var name = Marshal.StringToCoTaskMemUTF8(espeakVoice);
            try
            {
                if (initialize(AudioOutputSynchronous, 0, data, 0) < 0 || setVoice(name) != 0)
                {
                    log.LogWarning("espeak-ng could not start the {Voice} voice", espeakVoice);
                    return null;
                }
            }
            finally
            {
                Marshal.FreeCoTaskMem(data);
                Marshal.FreeCoTaskMem(name);
            }

            // Piper's own settings: graph optimisation off and no memory arena, which this model runs much faster with.
            using var options = new Microsoft.ML.OnnxRuntime.SessionOptions
            {
                GraphOptimizationLevel = GraphOptimizationLevel.ORT_DISABLE_ALL,
                EnableCpuMemArena = false,
                EnableMemoryPattern = false,
            };
            // Idle threads sleep instead of spinning; on a busy laptop spinning made requests ten times slower.
            options.AddSessionConfigEntry("session.intra_op.allow_spinning", "0");
            var session = new InferenceSession(model, options);
            log.LogInformation("Piper voice {Model} loaded", Path.GetFileName(model));
            return new Voice(session, toPhonemes, ids,
                root.GetProperty("audio").GetProperty("sample_rate").GetInt32(),
                inference.GetProperty("noise_scale").GetSingle(),
                inference.GetProperty("length_scale").GetSingle(),
                inference.GetProperty("noise_w").GetSingle(),
                session.InputMetadata.ContainsKey("sid"));
        }
        catch (Exception e) when (e is IOException or JsonException or KeyNotFoundException or InvalidOperationException
            or DllNotFoundException or EntryPointNotFoundException or BadImageFormatException or OnnxRuntimeException
            or UnauthorizedAccessException)
        {
            log.LogWarning(e, "The Vietnamese server voice could not be loaded");
            return null;
        }
    }

    [System.Text.RegularExpressions.GeneratedRegex(@"\([a-z]{2,3}(?:-[a-z0-9]+)?\)")]
    private static partial System.Text.RegularExpressions.Regex LanguageMark();

    private static T Function<T>(IntPtr library, string name) where T : Delegate =>
        Marshal.GetDelegateForFunctionPointer<T>(NativeLibrary.GetExport(library, name));

    public void Dispose()
    {
        if (voice.IsValueCreated) voice.Value?.Session.Dispose();
        running.Dispose();
    }

    /// <summary>Wraps Piper's raw 16-bit mono samples in a WAV header the browser can play.</summary>
    public static byte[] Wav(byte[] pcm, int sampleRate)
    {
        using var wav = new MemoryStream(44 + pcm.Length);
        using var w = new BinaryWriter(wav);
        w.Write("RIFF"u8);
        w.Write(36 + pcm.Length);
        w.Write("WAVEfmt "u8);
        w.Write(16);
        w.Write((short)1); // PCM
        w.Write((short)1); // mono
        w.Write(sampleRate);
        w.Write(sampleRate * 2); // bytes per second
        w.Write((short)2); // bytes per sample frame
        w.Write((short)16); // bits per sample
        w.Write("data"u8);
        w.Write(pcm.Length);
        w.Write(pcm);
        w.Flush();
        return wav.ToArray();
    }
}

/// <summary>Reads Tom's Vietnamese sentences aloud with the server's voice. The audio is made per request and never stored.</summary>
public static class Speech
{
    public const string RateLimit = "speech";
    public const int RequestsPerMinute = 60;
    public const int MaxLength = 1000;
    /// <summary>A whole answer read by the streaming voice; Tom's answers are far shorter.</summary>
    public const int MaxStreamLength = 6000;

    public record SpeakRequest(string? Text);
    public record StreamRequest(string? Text, string? Voice);

    /// <summary>
    /// Tts:Provider picks Tom's voice: "vieneu" (default; Hải Đăng and Quỳnh Anh, on a computer with the RAM for it),
    /// "gemini" (Gemini's speech model, for a deployed server) or "none" (the browser's voices only).
    /// </summary>
    public static IServiceCollection AddSpeech(this IServiceCollection services, IConfiguration config)
    {
        services.AddSingleton<ISpeechEngine, PiperSpeech>();
        switch (config["Tts:Provider"]?.Trim().ToLowerInvariant())
        {
            case "gemini":
                services.AddSingleton(sp => new GeminiVoice(
                    new HttpClient(new SocketsHttpHandler
                    {
                        PooledConnectionLifetime = TimeSpan.FromMinutes(10),
                        PooledConnectionIdleTimeout = TimeSpan.FromMinutes(3),
                        EnableMultipleHttp2Connections = true,
                    })
                    {
                        Timeout = TimeSpan.FromMinutes(3),
                    },
                    config,
                    sp.GetRequiredService<ILogger<GeminiVoice>>()));
                services.AddSingleton<IVoiceStream>(sp => sp.GetRequiredService<GeminiVoice>());
                break;
            case "none":
                services.AddSingleton<IVoiceStream, NoVoice>();
                break;
            default:
                services.AddSingleton<VieNeuVoice>();
                services.AddSingleton<IVoiceStream>(sp => sp.GetRequiredService<VieNeuVoice>());
                services.AddHostedService(sp => sp.GetRequiredService<VieNeuVoice>());
                break;
        }
        return services;
    }

    public static RateLimitPartition<string> Partition(HttpContext http) =>
        RateLimitPartition.GetFixedWindowLimiter(
            http.User.FindFirstValue(ClaimTypes.NameIdentifier) ?? "anonymous",
            _ => new FixedWindowRateLimiterOptions
            {
                PermitLimit = http.RequestServices.GetRequiredService<IConfiguration>()
                    .GetValue("RateLimits:SpeechRequestsPerMinute", RequestsPerMinute),
                Window = TimeSpan.FromMinutes(1),
                QueueLimit = 0,
            });

    public static void MapSpeech(this IEndpointRouteBuilder api)
    {
        // Lets the app decide, before reading, how the server can help: `mixed` is the voice that reads whole answers
        // (both languages, streamed), `vi` any server voice for Vietnamese.
        api.MapGet("/tts/status", (ISpeechEngine engine, IVoiceStream stream) => Results.Ok(new
        {
            vi = engine.Ready || stream.Ready,
            piper = engine.Ready,
            mixed = stream.Ready,
            // The streaming voice reads English like a native speaker (Gemini; VieNeu is a Vietnamese voice).
            english = stream.Ready && stream.English,
            voices = stream.Ready ? stream.Voices : [],
            // The same voices with the names to show; the app's voice picker reads these.
            voiceOptions = stream.Ready ? stream.Options : [],
        }));

        // Reads a whole answer with one voice, Vietnamese and English alike, as raw 16-bit mono PCM streamed while it
        // is made (X-Sample-Rate gives the rate). Closing the request stops the reading.
        api.MapPost("/tts/stream", async (StreamRequest input, IVoiceStream stream, HttpContext http, CancellationToken cancel) =>
        {
            var text = input.Text?.Trim();
            if (string.IsNullOrEmpty(text) || text.Length > MaxStreamLength)
                return Results.Problem(statusCode: StatusCodes.Status400BadRequest,
                    detail: $"Send between 1 and {MaxStreamLength} characters.");
            if (!stream.Ready) return Results.NotFound();
            var voice = input.Voice ?? stream.Voices.FirstOrDefault() ?? "";
            if (!stream.Voices.Contains(voice))
                return Results.Problem(statusCode: StatusCodes.Status400BadRequest, detail: "Unknown voice.");

            var audio = await stream.OpenAsync(text, voice, cancel);
            if (audio is null)
                return Results.Problem(statusCode: StatusCodes.Status503ServiceUnavailable,
                    detail: "The server voice is busy or unavailable. Try again later.");
            http.Response.Headers.CacheControl = "no-store";
            http.Response.Headers["X-Sample-Rate"] = stream.SampleRate.ToString();
            return Results.Stream(audio, "audio/pcm");
        }).RequireAuthorization().RequireRateLimiting(RateLimit);

        api.MapPost("/tts", async (SpeakRequest input, ISpeechEngine engine, HttpContext http, CancellationToken cancel) =>
        {
            var text = input.Text?.Trim();
            if (string.IsNullOrEmpty(text) || text.Length > MaxLength)
                return Results.Problem(statusCode: StatusCodes.Status400BadRequest,
                    detail: $"Send between 1 and {MaxLength} characters.");
            if (!engine.Ready) return Results.NotFound();

            var wav = await engine.SpeakAsync(text, cancel);
            if (wav is null)
                return Results.Problem(statusCode: StatusCodes.Status503ServiceUnavailable,
                    detail: "The server voice is busy or unavailable. Try again later.");
            http.Response.Headers.CacheControl = "no-store";
            return Results.File(wav, "audio/wav");
        }).RequireAuthorization().RequireRateLimiting(RateLimit);
    }
}
