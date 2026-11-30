using System.Text.Json;
using System.Text.Json.Serialization;
using EnglishUp.Api;
using EnglishUp.Api.Data;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(builder.Configuration.GetConnectionString("Default"), npgsql => npgsql.UseVector()));
builder.Services.AddAuthorizationBuilder().AddPolicy(Admin.Policy, policy => policy.RequireRole(Admin.Role));
builder.Services.AddSingleton(TimeProvider.System);
builder.Services.AddSingleton<ContentStore>();
builder.Services.AddResponseCompression(options => options.EnableForHttps = true);
builder.Services.AddHttpClient<IEmbedder, GeminiEmbedder>();
builder.Services.AddHttpClient<IAnswerer, GeminiAnswerer>();
builder.Services.AddHttpClient<IWritingGrader, GeminiWritingGrader>();
builder.Services.AddHttpClient<IWordFiller, GeminiWordFiller>();
builder.Services.AddSingleton<Writing.Quota>();
builder.Services.AddAppRateLimits();
builder.Services.AddSingleton<IGoogleTokenValidator, GoogleTokenValidator>();
builder.Services.AddSpeech(builder.Configuration);
builder.Services.AddHosting(builder.Configuration, builder.Environment);
// Optional fields (e.g. an attempt without learningLanguage) stay absent, matching the client schemas.
builder.Services.ConfigureHttpJsonOptions(options =>
    options.SerializerOptions.DefaultIgnoreCondition = JsonIgnoreCondition.WhenWritingNull);
builder.Services
    .AddIdentityApiEndpoints<IdentityUser>(options =>
    {
        options.User.RequireUniqueEmail = true;
        options.Password.RequiredLength = 8;
    })
    .AddRoles<IdentityRole>()
    .AddEntityFrameworkStores<AppDbContext>();

var app = builder.Build();

// `dotnet run --project EnglishUp.Api -- assistant-timing "question"` times each step of a tutor answer against the real
// database and Gemini (one embedding and one answer from the free quota), saves nothing, then exits.
if (args.Contains("assistant-timing"))
{
    var question = args.SkipWhile(a => a != "assistant-timing").Skip(1).FirstOrDefault()
        ?? "\"routine\" và \"habit\" khác nhau thế nào?";
    using var scope = app.Services.CreateScope();
    await Assistant.TimeStepsAsync(scope.ServiceProvider, question, Console.WriteLine);
    return;
}

// `dotnet run --project EnglishUp.Api -- speech-check "Xin chào"` reads a sentence with the server's Vietnamese voice
// three times (the first run loads it) and prints the timings, without saving any audio, then exits.
if (args.Contains("speech-check"))
{
    var engine = app.Services.GetRequiredService<ISpeechEngine>();
    var text = args.SkipWhile(a => a != "speech-check").Skip(1).FirstOrDefault() ?? "Xin chào, mình là trợ giảng Tom.";
    Console.WriteLine($"Ready: {engine.Ready}");
    for (var run = 1; run <= 3 && engine.Ready; run++)
    {
        var clock = System.Diagnostics.Stopwatch.StartNew();
        var wav = await engine.SpeakAsync(text, CancellationToken.None);
        Console.WriteLine($"Run {run}: {(wav is null ? "failed" : $"{wav.Length - 44} bytes, {(wav.Length - 44) / 44100.0:0.0} s of audio")} in {clock.ElapsedMilliseconds} ms");
    }

    // The voice that reads whole answers (Tts:Provider): start it as the API does, then read a mixed sentence with
    // each voice. With --sample-folder <dir> each reading is also saved there as <voice>.wav for a listening test;
    // the app itself never stores audio.
    var stream = app.Services.GetRequiredService<IVoiceStream>();
    if (stream is IHostedService hosted) await hosted.StartAsync(CancellationToken.None);
    for (var wait = 0; wait < 300 && !stream.Ready; wait++) await Task.Delay(1000);
    Console.WriteLine($"{stream.GetType().Name} ready: {stream.Ready} {string.Join(", ", stream.Voices)}");
    var sampleFolder = args.SkipWhile(a => a != "--sample-folder").Skip(1).FirstOrDefault();
    const string mixed = "Từ routine chỉ thói quen hằng ngày. Ví dụ: She follows a morning routine before work. Bạn hiểu chưa?";
    foreach (var voice in stream.Voices)
    {
        var clock = System.Diagnostics.Stopwatch.StartNew();
        await using var audio = await stream.OpenAsync(mixed, voice, CancellationToken.None);
        if (audio is null)
        {
            Console.WriteLine($"{voice}: refused");
            continue;
        }
        var buffer = new byte[16384];
        using var pcm = new MemoryStream();
        long first = -1;
        int read;
        while ((read = await audio.ReadAsync(buffer)) > 0)
        {
            if (first < 0) first = clock.ElapsedMilliseconds;
            pcm.Write(buffer, 0, read);
        }
        Console.WriteLine($"{voice}: first audio after {first} ms, {pcm.Length / 2.0 / stream.SampleRate:0.0} s of audio in {clock.ElapsedMilliseconds} ms");
        if (sampleFolder is not null && pcm.Length > 0)
        {
            Directory.CreateDirectory(sampleFolder);
            var file = Path.Combine(sampleFolder, $"{voice}.wav");
            await File.WriteAllBytesAsync(file, PiperSpeech.Wav(pcm.ToArray(), stream.SampleRate));
            Console.WriteLine($"  saved {file}");
        }
    }
    if (stream is IHostedService started) await started.StopAsync(CancellationToken.None);
    return;
}

// `dotnet run --project EnglishUp.Api -- migrate` applies the EF Core migrations the database does not have yet, then
// exits. The deployed API never migrates by itself: run this once from a computer whose ConnectionStrings:Default points
// at the shared Supabase database, before deploying code that needs the new tables.
if (args.Contains("migrate"))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    var pending = (await db.Database.GetPendingMigrationsAsync()).ToList();
    Console.WriteLine(pending.Count == 0 ? "The database is up to date." : "Applying: " + string.Join(", ", pending));
    if (pending.Count > 0) await db.Database.MigrateAsync();
    return;
}

if (app.Environment.IsDevelopment())
{
    if (string.IsNullOrEmpty(app.Configuration.GetConnectionString("Default")))
        throw new InvalidOperationException(
            "Set ConnectionStrings:Default to your Supabase session pooler: see README, 'Optional account server'.");
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.Migrate();
    // A fresh database gets the seed lessons, so a new clone runs without extra steps.
    if (!db.ContentItems.Any()) await Content.SeedAsync(db, Content.SeedFolder, DateTimeOffset.UtcNow);
}

// `dotnet run --project EnglishUp.Api -- seed [--overwrite] [--kind <kind>]` copies the src/data seed lessons into
// ContentItems, then exits. Items already there (an admin's edits) are kept unless --overwrite puts the seed's version
// back; --kind limits the run to one kind, such as guide.
if (args.Contains("seed"))
{
    var kind = args.SkipWhile(a => a != "--kind").Skip(1).FirstOrDefault();
    using var scope = app.Services.CreateScope();
    var report = await Content.SeedAsync(scope.ServiceProvider.GetRequiredService<AppDbContext>(), Content.SeedFolder,
        DateTimeOffset.UtcNow, args.Contains("--overwrite"), kind);
    Console.WriteLine($"Seed done: {report}");
    return;
}

// `dotnet run --project EnglishUp.Api -- ingest [max]` embeds the learning content for the assistant, then exits.
// A max keeps part of the free daily quota (1,000 embeddings) for learners' searches.
if (args.Contains("ingest"))
{
    int? max = int.TryParse(args.SkipWhile(a => a != "ingest").Skip(1).FirstOrDefault(), out var limit) ? limit : null;
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    try
    {
        var report = await Knowledge.IngestAsync(db, scope.ServiceProvider.GetRequiredService<IEmbedder>(),
            Knowledge.BuildChunks(await db.ContentItems.AsNoTracking().ToListAsync()), Console.WriteLine, max: max);
        Console.WriteLine($"Ingest done: {report}");
    }
    catch (DailyQuotaException)
    {
        Console.WriteLine($"Gemini's free daily quota is used up with {await db.KnowledgeChunks.CountAsync()} chunks saved. " +
            "Run ingest again after it resets (about 15:00 Vietnam time).");
        Environment.ExitCode = 1;
    }
    return;
}

// `dotnet run --project EnglishUp.Api -- eval <questions.json> [report.md]` runs the assistant evaluation, then exits.
// Each question uses one embedding and one answer from the free Gemini quota.
if (args.Contains("eval"))
{
    var paths = args.SkipWhile(a => a != "eval").Skip(1).ToArray();
    var items = Evaluation.Load(paths[0]);
    // With a report path, results stopped by the daily quota wait in <report>.progress.json for the next run.
    var progress = paths.Length > 1 ? paths[1] + ".progress.json" : null;
    var done = progress is not null && File.Exists(progress)
        ? JsonSerializer.Deserialize<List<EvalResult>>(File.ReadAllText(progress), JsonSerializerOptions.Web)
        : null;
    using var scope = app.Services.CreateScope();
    var answerer = scope.ServiceProvider.GetRequiredService<IAnswerer>();
    var results = await Evaluation.RunAsync(scope.ServiceProvider.GetRequiredService<AppDbContext>(),
        scope.ServiceProvider.GetRequiredService<IEmbedder>(), answerer, items, Console.WriteLine, done: done);
    var report = Evaluation.Report(results, (answerer as GeminiAnswerer)?.Model ?? "unknown", DateTimeOffset.UtcNow, items.Count);
    if (progress is not null)
    {
        File.WriteAllText(paths[1], report);
        if (results.Count < items.Count) File.WriteAllText(progress, JsonSerializer.Serialize(results, JsonSerializerOptions.Web));
        else File.Delete(progress);
    }
    else Console.WriteLine(report);
    Environment.ExitCode = results.Count < items.Count ? 1 : 0;
    return;
}

// `dotnet run --project EnglishUp.Api -- demo [remove]` adds (or removes) labelled demo learners for the
// leaderboard, then exits. They have no password, so nobody can sign in as them.
if (args.Contains("demo"))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    if (args.Contains("remove"))
        Console.WriteLine($"Removed {await Demo.RemoveAsync(db)} demo learners.");
    else
        Console.WriteLine($"Added {await Demo.SeedAsync(db,
            scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>(), DateTimeOffset.UtcNow)} " +
            "demo learners. Remove them with: demo remove");
    return;
}

// `dotnet run --project EnglishUp.Api -- admin <email> [--remove]` puts an existing account in the Admin
// role (or takes it out), then exits. The learner signs out and in again to get a token with the change.
if (args.Contains("admin"))
{
    var email = args.SkipWhile(a => a != "admin").Skip(1).FirstOrDefault(a => !a.StartsWith("--"));
    var remove = args.Contains("--remove");
    using var scope = app.Services.CreateScope();
    var users = scope.ServiceProvider.GetRequiredService<UserManager<IdentityUser>>();
    var done = email is not null && (remove
        ? await Admin.RevokeAsync(users, email)
        : await Admin.GrantAsync(users, scope.ServiceProvider.GetRequiredService<RoleManager<IdentityRole>>(), email));
    Console.WriteLine(!done
        ? "Usage: admin <email of an existing account> [--remove]. No account has that email."
        : remove
            ? $"{email} is no longer an admin."
            : $"{email} is now an admin. Sign out and in again to open /admin.");
    Environment.ExitCode = done ? 0 : 1;
    return;
}

app.UseHosting();

// The lesson library is a few megabytes of public JSON, so it is compressed; responses that carry
// tokens or personal data are left alone, because compressing secrets over HTTPS invites BREACH.
app.UseWhen(context => context.Request.Path.StartsWithSegments("/api/content"),
    branch => branch.UseResponseCompression());

app.UseRateLimiter();

// The React app reaches these through the Vite /api proxy, so no CORS policy is needed.
var api = app.MapGroup("/api");
api.MapIdentityApi<IdentityUser>().LimitRegistration();
api.MapGoogleAuth();
api.MapSync();
api.MapPoints();
api.MapCommunity();
api.MapGame();
api.MapKnowledge();
api.MapAssistant();
api.MapWriting();
api.MapAdmin();
api.MapContent();
api.MapContentImport();
api.MapSpeech();
api.MapGet("/health", () => Results.Ok(new { status = "ok" }));

app.Run();

public partial class Program;
