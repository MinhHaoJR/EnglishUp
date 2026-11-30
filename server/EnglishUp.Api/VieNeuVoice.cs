using System.Diagnostics;
using System.Net;
using System.Net.Http.Json;
using System.Net.Sockets;
using System.Security.Cryptography;
using System.Text.Json.Serialization;

namespace EnglishUp.Api;

/// <summary>
/// A voice that reads a whole answer, Vietnamese and English alike, and streams it as it is made, so the learner
/// hears one continuous voice instead of a switch between a Vietnamese and an English voice.
/// </summary>
public interface IVoiceStream
{
    bool Ready { get; }
    IReadOnlyList<string> Voices { get; }

    /// <summary>The voices with the names the app shows; by default each id stands for itself.</summary>
    IReadOnlyList<VoiceOption> Options => [.. Voices.Select(v => new VoiceOption(v, v, v))];
    /// <summary>Samples a second of the streamed 16-bit little-endian mono PCM.</summary>
    int SampleRate { get; }

    /// <summary>The audio stream, or null when the voice is unavailable or refused the text.</summary>
    Task<Stream?> OpenAsync(string text, string voice, CancellationToken cancel);

    /// <summary>
    /// Brings the voice back into memory in the background before it is needed (a busy computer pages an idle model
    /// out, and the first reading then stutters). Returns at once; does nothing when the voice is off or was just used.
    /// </summary>
    void Warm();

    /// <summary>
    /// True when the voice reads English like a native speaker, so an English-only text such as an examiner's question
    /// sounds right in it; VieNeu is a Vietnamese voice, so the app reads such texts with the browser's English voice.
    /// </summary>
    bool English => false;
}

/// <summary>
/// Runs server/tts/vieneu_server.py (VieNeu-TTS v3 Turbo, Apache-2.0, CPU) with the Python of server/tools/vieneu/.venv
/// next to the API, on a free 127.0.0.1 port with a fresh token, and restarts it if it stops. Without that Python
/// (not installed, or Tts:VieNeu:Enabled is false) the voice is simply not ready and the app reads aloud as before.
/// </summary>
public sealed class VieNeuVoice : BackgroundService, IVoiceStream
{
    private const int MaxRestarts = 5;
    private static readonly TimeSpan LoadTimeout = TimeSpan.FromMinutes(5);

    private readonly IConfiguration config;
    private readonly ILogger<VieNeuVoice> log;
    private readonly string python;
    private readonly string script;
    private readonly string modelHome;
    private readonly string token = Convert.ToHexString(RandomNumberGenerator.GetBytes(24));
    private readonly HttpClient http = new() { Timeout = Timeout.InfiniteTimeSpan };
    private Process? process;
    // HttpClient keeps its base address once used, and each start picks a new port, so URIs are built here.
    private Uri? baseUri;
    private volatile bool ready;

    public VieNeuVoice(IConfiguration config, IHostEnvironment env, ILogger<VieNeuVoice> log)
    {
        this.config = config;
        this.log = log;
        var tools = Path.GetFullPath(Path.Combine(env.ContentRootPath, "..", "tools", "vieneu"));
        python = config["Tts:VieNeu:Python"] ?? Path.Combine(tools, ".venv",
            OperatingSystem.IsWindows() ? Path.Combine("Scripts", "python.exe") : Path.Combine("bin", "python"));
        script = config["Tts:VieNeu:Script"]
            ?? Path.GetFullPath(Path.Combine(env.ContentRootPath, "..", "tts", "vieneu_server.py"));
        modelHome = config["Tts:VieNeu:ModelFolder"] ?? Path.Combine(tools, "hf");
        http.DefaultRequestHeaders.Add("X-Tts-Token", token);
    }

    public bool Ready => ready;
    public IReadOnlyList<string> Voices { get; private set; } = [];

    /// <summary>The two presets in server/tts/voices, named as the learner sees them.</summary>
    public IReadOnlyList<VoiceOption> Options => [.. Voices.Select(v => v switch
    {
        "Hải Đăng" => new VoiceOption(v, "Hải Đăng (nam)", "Hai Dang (male)"),
        "Quỳnh Anh" => new VoiceOption(v, "Quỳnh Anh (nữ)", "Quynh Anh (female)"),
        _ => new VoiceOption(v, v, v),
    })];
    public int SampleRate { get; private set; } = 24000;

    private long lastUse;

    public void Warm()
    {
        if (!ready || baseUri is not { } uri) return;
        var now = Environment.TickCount64;
        // A reading or warm-up within the last half minute keeps the model in memory already.
        if (now - Interlocked.Read(ref lastUse) < 30_000) return;
        Interlocked.Exchange(ref lastUse, now);
        _ = Task.Run(async () =>
        {
            try
            {
                using var response = await http.PostAsync(new Uri(uri, "warm"), null);
            }
            catch (HttpRequestException)
            {
                // Warming is only a head start; a failed one changes nothing.
            }
        });
    }

    public async Task<Stream?> OpenAsync(string text, string voice, CancellationToken cancel)
    {
        Interlocked.Exchange(ref lastUse, Environment.TickCount64);
        if (!ready || baseUri is null) return null;
        try
        {
            var request = SpeakRequest(baseUri, text, voice);
            var response = await http.SendAsync(request, HttpCompletionOption.ResponseHeadersRead, cancel);
            if (!response.IsSuccessStatusCode)
            {
                response.Dispose();
                return null;
            }
            return new ResponseStream(response, await response.Content.ReadAsStreamAsync(cancel));
        }
        catch (HttpRequestException e)
        {
            log.LogWarning(e, "The VieNeu voice did not answer");
            return null;
        }
    }

    protected override async Task ExecuteAsync(CancellationToken stopping)
    {
        if (!config.GetValue("Tts:VieNeu:Enabled", true)) return;
        if (!File.Exists(python) || !File.Exists(script))
        {
            log.LogInformation("Tom's VieNeu voice is not installed ({Python}); reading aloud uses the other voices", python);
            return;
        }
        for (var start = 0; start <= MaxRestarts && !stopping.IsCancellationRequested; start++)
        {
            try
            {
                await RunOnceAsync(stopping);
            }
            catch (Exception e) when (e is not OperationCanceledException)
            {
                log.LogWarning(e, "The VieNeu voice stopped");
            }
            ready = false;
            if (!stopping.IsCancellationRequested) await Task.Delay(TimeSpan.FromSeconds(5), stopping).ContinueWith(_ => { });
        }
    }

    private async Task RunOnceAsync(CancellationToken stopping)
    {
        var port = FreePort();
        var info = new ProcessStartInfo(python)
        {
            ArgumentList = { "-u", script },
            RedirectStandardOutput = true,
            RedirectStandardError = true,
            UseShellExecute = false,
            CreateNoWindow = true,
        };
        info.Environment["VIENEU_PORT"] = port.ToString();
        info.Environment["VIENEU_TOKEN"] = token;
        info.Environment["VIENEU_PARENT_PID"] = Environment.ProcessId.ToString();
        info.Environment["HF_HOME"] = modelHome;
        // The model is downloaded once (README); after that the voice starts without the network.
        info.Environment["HF_HUB_OFFLINE"] = config.GetValue("Tts:VieNeu:Offline", true) ? "1" : "0";
        info.Environment["HF_HUB_DISABLE_TELEMETRY"] = "1";
        info.Environment["HF_HUB_DISABLE_SYMLINKS_WARNING"] = "1";
        info.Environment["PYTHONIOENCODING"] = "utf-8";

        using var started = Process.Start(info) ?? throw new InvalidOperationException("Python did not start");
        process = started;
        started.OutputDataReceived += (_, e) => { if (e.Data is { Length: > 0 }) log.LogDebug("{Line}", e.Data); };
        started.ErrorDataReceived += (_, e) => { if (e.Data is { Length: > 0 }) log.LogInformation("{Line}", e.Data); };
        started.BeginOutputReadLine();
        started.BeginErrorReadLine();
        baseUri = new Uri($"http://127.0.0.1:{port}/");

        // Loading the model takes a few seconds (minutes on the very first, downloading run).
        var clock = Stopwatch.StartNew();
        while (!ready && !started.HasExited && clock.Elapsed < LoadTimeout)
        {
            await Task.Delay(TimeSpan.FromSeconds(1), stopping);
            try
            {
                var health = await http.GetFromJsonAsync<Health>(new Uri(baseUri, "health"), stopping);
                if (health is { Ready: true })
                {
                    Voices = health.Voices;
                    SampleRate = health.SampleRate;
                    ready = true;
                    log.LogInformation("Tom's VieNeu voice is ready ({Voices}) after {Seconds:0} s",
                        string.Join(", ", Voices), clock.Elapsed.TotalSeconds);
                }
            }
            catch (HttpRequestException)
            {
                // Still loading.
            }
        }
        if (!ready) throw new InvalidOperationException("The VieNeu voice did not become ready");
        await started.WaitForExitAsync(stopping);
    }

    public override async Task StopAsync(CancellationToken cancel)
    {
        ready = false;
        try
        {
            if (process is { HasExited: false } p) p.Kill(entireProcessTree: true);
        }
        catch (InvalidOperationException)
        {
            // Already gone.
        }
        await base.StopAsync(cancel);
    }

    public override void Dispose()
    {
        http.Dispose();
        base.Dispose();
    }

    /// <summary>
    /// The request to the Python server. Its body has a Content-Length: JsonContent would be sent chunked, which
    /// Python's http.server does not read, so every reading came back refused and the app fell back to other voices.
    /// </summary>
    public static HttpRequestMessage SpeakRequest(Uri baseUri, string text, string voice) =>
        new(HttpMethod.Post, new Uri(baseUri, "speak"))
        {
            Content = new StringContent(System.Text.Json.JsonSerializer.Serialize(new { text, voice }),
                System.Text.Encoding.UTF8, "application/json"),
        };

    private static int FreePort()
    {
        using var listener = new TcpListener(IPAddress.Loopback, 0);
        listener.Start();
        return ((IPEndPoint)listener.LocalEndpoint).Port;
    }

    private sealed record Health(
        [property: JsonPropertyName("ready")] bool Ready,
        [property: JsonPropertyName("voices")] string[] Voices,
        [property: JsonPropertyName("sampleRate")] int SampleRate);

    /// <summary>The response body; disposing it also releases the response, which closes the stream to Python.</summary>
    private sealed class ResponseStream(HttpResponseMessage response, Stream inner) : Stream
    {
        public override bool CanRead => true;
        public override bool CanSeek => false;
        public override bool CanWrite => false;
        public override long Length => throw new NotSupportedException();
        public override long Position { get => throw new NotSupportedException(); set => throw new NotSupportedException(); }
        public override void Flush() { }
        public override int Read(byte[] buffer, int offset, int count) => inner.Read(buffer, offset, count);
        public override ValueTask<int> ReadAsync(Memory<byte> buffer, CancellationToken cancel = default) =>
            inner.ReadAsync(buffer, cancel);
        public override long Seek(long offset, SeekOrigin origin) => throw new NotSupportedException();
        public override void SetLength(long value) => throw new NotSupportedException();
        public override void Write(byte[] buffer, int offset, int count) => throw new NotSupportedException();

        protected override void Dispose(bool disposing)
        {
            if (disposing)
            {
                inner.Dispose();
                response.Dispose();
            }
            base.Dispose(disposing);
        }
    }
}
