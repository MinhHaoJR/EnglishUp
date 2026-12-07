using System.Net;
using System.Text.Json;

namespace EnglishUp.Api;

/// <summary>
/// Gemini took the call, or may have, but nothing usable came back: it timed out, or a successful reply was unreadable
/// or empty. It is an <see cref="HttpRequestException"/>, so whatever handles an outage handles this too.
/// </summary>
public class SpentCallException(string message, HttpStatusCode status, Exception? inner = null)
    : HttpRequestException(message, inner, status);

/// <summary>A free-tier daily limit is used up; waiting minutes will not help.</summary>
public class DailyQuotaException()
    : HttpRequestException("Gemini daily quota used up", null, HttpStatusCode.TooManyRequests);

/// <summary>Shared Gemini REST call; keys come from user-secrets or the environment, never the client.</summary>
public static class Gemini
{
    private const string DefaultBaseUrl = "https://generativelanguage.googleapis.com";

    /// <summary>
    /// Base origin for Gemini REST calls. Defaults to <see cref="DefaultBaseUrl"/>; set <c>Gemini:BaseUrl</c> (and
    /// optional <c>Gemini:ProxySecret</c>) when a hosting region is geo-blocked by Google AI Studio and must relay
    /// through a supported US region.
    /// </summary>
    public static string BaseUrl(IConfiguration config)
    {
        var raw = config["Gemini:BaseUrl"]?.Trim().Trim('"', '\'').Trim().TrimEnd('/');
        if (string.IsNullOrEmpty(raw)) return DefaultBaseUrl;
        if (!Uri.TryCreate(raw, UriKind.Absolute, out var uri)
            || (uri.Scheme != Uri.UriSchemeHttps && uri.Scheme != Uri.UriSchemeHttp))
            throw new InvalidOperationException("Gemini:BaseUrl must be an absolute HTTP/HTTPS URL.");
        return raw;
    }

    private static string? ProxySecret(IConfiguration config)
    {
        var raw = config["Gemini:ProxySecret"]?.Trim().Trim('"', '\'').Trim();
        return string.IsNullOrEmpty(raw) ? null : raw;
    }

    /// <summary>
    /// Gemini:ApiKey first, then any Gemini:ApiKeys:0, :1 ... as backups. Keys from one Google Cloud project share
    /// that project's quota, so a backup only adds headroom when it belongs to another project.
    /// </summary>
    public static IReadOnlyList<string> Keys(IConfiguration config) =>
        new[] { config["Gemini:ApiKey"] }
            .Concat(config.GetSection("Gemini:ApiKeys").GetChildren().Select(c => c.Value))
            .Select(k => k?.Trim().Trim('"', '\'').Trim())
            .Where(k => !string.IsNullOrEmpty(k))
            .Distinct()
            .ToList()!;

    // Index of the key to try first, so later calls skip a key that just hit its limit or was refused.
    private static int current;

    public static async Task<T> PostAsync<T>(HttpClient http, IConfiguration config, string model, string method,
        object body, CancellationToken ct)
    {
        using var response = await SendWithKeysAsync(http, config, model, method, body, ct);
        return await ReadAsync<T>(response, method, ct);
    }

    /// <summary>
    /// streamGenerateContent as server-sent events, handed back as soon as the headers arrive so the caller can pass the
    /// pieces on while they are made. Keys rotate as in <see cref="PostAsync{T}"/>; the caller disposes the response.
    /// </summary>
    public static Task<HttpResponseMessage> OpenStreamAsync(HttpClient http, IConfiguration config, string model,
        object body, CancellationToken ct) =>
        SendWithKeysAsync(http, config, model, "streamGenerateContent", body, ct, "?alt=sse",
            HttpCompletionOption.ResponseHeadersRead);

    /// <summary>The first successful response over the keys; the caller disposes it.</summary>
    private static async Task<HttpResponseMessage> SendWithKeysAsync(HttpClient http, IConfiguration config, string model,
        string method, object body, CancellationToken ct, string query = "",
        HttpCompletionOption completion = HttpCompletionOption.ResponseContentRead)
    {
        var keys = Keys(config);
        if (keys.Count == 0)
            throw new InvalidOperationException("Set Gemini:ApiKey with dotnet user-secrets: see README.");
        var baseUrl = BaseUrl(config);
        // Only send the proxy secret to an explicitly configured relay, never directly to Google's origin.
        var proxySecret = !string.Equals(baseUrl, DefaultBaseUrl, StringComparison.OrdinalIgnoreCase)
            ? ProxySecret(config)
            : null;
        var start = Volatile.Read(ref current);
        var allDaily = true;
        var limited = false;
        HttpRequestException? refused = null;
        for (var i = 0; i < keys.Count; i++)
        {
            var index = (start + i) % keys.Count;
            var request = new HttpRequestMessage(HttpMethod.Post,
                $"{baseUrl}/v1beta/models/{model}:{method}{query}")
            {
                Content = JsonContent.Create(body),
            };
            request.Headers.Add("x-goog-api-key", keys[index]);
            if (proxySecret is not null) request.Headers.Add("x-gemini-proxy-secret", proxySecret);
            var response = await SendAsync(http, request, method, completion, ct);
            if (response.StatusCode == HttpStatusCode.TooManyRequests)
            {
                // This key is at its limit: move on to the next one.
                limited = true;
                allDaily &= (await response.Content.ReadAsStringAsync(ct)).Contains("PerDay");
                response.Dispose();
                Volatile.Write(ref current, (index + 1) % keys.Count);
                continue;
            }
            if (!response.IsSuccessStatusCode)
            {
                var errorBody = await response.Content.ReadAsStringAsync(ct);
                var summary = ErrorSummary(errorBody);
                var error = new HttpRequestException(
                    $"Gemini {method} failed: {(int)response.StatusCode}{(string.IsNullOrEmpty(summary) ? "" : $" ({summary})")}",
                    null, response.StatusCode);
                var keyRefused = IsKeyRefused(response.StatusCode, errorBody);
                response.Dispose();
                if (!keyRefused) throw error;
                // A revoked or mistyped key must not stay the current one, or every later call fails on it.
                refused = error;
                Volatile.Write(ref current, (index + 1) % keys.Count);
                continue;
            }
            Volatile.Write(ref current, index);
            return response;
        }
        // No key was merely at its limit, so every one was refused.
        if (!limited) throw refused!;
        if (allDaily) throw new DailyQuotaException();
        throw new HttpRequestException($"Gemini {method} rate limited", null, HttpStatusCode.TooManyRequests);
    }

    private static async Task<HttpResponseMessage> SendAsync(HttpClient http, HttpRequestMessage request, string method,
        HttpCompletionOption completion, CancellationToken ct)
    {
        try
        {
            return await http.SendAsync(request, completion, ct);
        }
        // HttpClient's own timeout also arrives as a cancellation; the caller's token tells the two apart.
        catch (OperationCanceledException e) when (!ct.IsCancellationRequested)
        {
            throw new SpentCallException($"Gemini {method} timed out", HttpStatusCode.GatewayTimeout, e);
        }
    }

    private static async Task<T> ReadAsync<T>(HttpResponseMessage response, string method, CancellationToken ct)
    {
        try
        {
            if (await response.Content.ReadFromJsonAsync<T>(ct) is { } reply) return reply;
        }
        // InvalidOperationException: the reply names a character set .NET does not know.
        catch (Exception e) when (e is JsonException or InvalidOperationException)
        {
            throw new SpentCallException($"Gemini {method} sent an unreadable reply", HttpStatusCode.BadGateway, e);
        }
        throw new SpentCallException($"Gemini {method} sent an empty reply", HttpStatusCode.BadGateway);
    }

    /// <summary>The fault is the key's, so another key may work: 401, 403, or Gemini's 400 for an invalid or expired key.</summary>
    private static bool IsKeyRefused(HttpStatusCode status, string body) =>
        status is HttpStatusCode.Unauthorized or HttpStatusCode.Forbidden
        || (status == HttpStatusCode.BadRequest
            && (body.Contains("API_KEY_INVALID", StringComparison.Ordinal)
                || body.Contains("API key expired", StringComparison.OrdinalIgnoreCase)));

    private static string ErrorSummary(string body)
    {
        if (string.IsNullOrWhiteSpace(body)) return "";
        try
        {
            using var doc = JsonDocument.Parse(body);
            if (!doc.RootElement.TryGetProperty("error", out var error)) return "";
            var status = error.TryGetProperty("status", out var s) ? s.GetString() : null;
            var message = error.TryGetProperty("message", out var m) ? m.GetString() : null;
            var joined = string.Join(": ",
                new[] { status, message }.Where(p => !string.IsNullOrWhiteSpace(p)
                    && !p.Contains("AIza", StringComparison.Ordinal)));
            return joined.Length > 180 ? joined[..180] : joined;
        }
        catch (JsonException)
        {
            return "";
        }
    }

    public const int MaxTries = 5;

    /// <summary>
    /// Waits out the free tier's per-minute limit (default 61 s) and retries, up to <see cref="MaxTries"/> calls;
    /// the daily limit and other errors are thrown at once.
    /// </summary>
    public static async Task<T> WithRetryAsync<T>(Func<Task<T>> call, TimeSpan? retryAfter, Action<string>? log,
        CancellationToken ct)
    {
        for (var tries = 1; ; tries++)
        {
            try
            {
                return await call();
            }
            catch (HttpRequestException e) when (e is not DailyQuotaException
                && e.StatusCode == HttpStatusCode.TooManyRequests && tries < MaxTries)
            {
                log?.Invoke("Rate limited; waiting a minute");
                await Task.Delay(retryAfter ?? TimeSpan.FromSeconds(61), ct);
            }
        }
    }

    /// <summary>503 with a reason the learner can act on.</summary>
    public static IResult Unavailable(HttpRequestException e) => Results.Problem(e switch
    {
        DailyQuotaException => "Today's AI quota is used up; try again tomorrow.",
        { StatusCode: HttpStatusCode.TooManyRequests } => "The AI quota is used up for now; try again in a minute.",
        _ => "The AI service is unavailable.",
    }, statusCode: StatusCodes.Status503ServiceUnavailable);
}
