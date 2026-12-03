using Google.Apis.Auth;
using Microsoft.AspNetCore.Authentication.BearerToken;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.RateLimiting;

namespace EnglishUp.Api;

/// <summary>A Google ID token that passed validation: the stable subject and the verified email.</summary>
public record GoogleIdentity(string Subject, string Email, bool EmailVerified);

/// <summary>Checks a Google ID token; a fake replaces it in tests so they never reach Google.</summary>
public interface IGoogleTokenValidator
{
    /// <summary>Null when the token is malformed, expired, badly signed or issued for another client.</summary>
    Task<GoogleIdentity?> ValidateAsync(string credential, string clientId);
}

public class GoogleTokenValidator : IGoogleTokenValidator
{
    public async Task<GoogleIdentity?> ValidateAsync(string credential, string clientId)
    {
        try
        {
            var payload = await GoogleJsonWebSignature.ValidateAsync(credential,
                new GoogleJsonWebSignature.ValidationSettings { Audience = [clientId] });
            return string.IsNullOrEmpty(payload.Subject) || string.IsNullOrEmpty(payload.Email)
                ? null
                : new GoogleIdentity(payload.Subject, payload.Email, payload.EmailVerified);
        }
        catch (InvalidJwtException)
        {
            return null;
        }
    }
}

/// <summary>Sign in or register with a Google ID token (the browser gets it from Google Identity Services).</summary>
public static class GoogleAuth
{
    private static readonly System.Text.Json.JsonSerializerOptions WithNulls = new(System.Text.Json.JsonSerializerDefaults.Web);
    private const string Provider = "Google";
    private const int MaxCredentialLength = 8192;

    public record GoogleLogin(string? Credential);

    /// <summary>Set on a Google sign-in that created the account; the token JSON itself stays as /api/login writes it.</summary>
    public const string CreatedHeader = "X-Account-Created";

    public static void MapGoogleAuth(this IEndpointRouteBuilder api)
    {
        // The client ID is public; the browser needs it to start Google's sign-in.
        api.MapGet("/auth/providers", (IConfiguration config) =>
        {
            var clientId = ClientId(config);
            // The app ignores nulls globally; this reply keeps `"google": null` so the client can tell "off" from "missing".
            return Results.Json(new { google = clientId is null ? null : new { clientId } }, WithNulls);
        });

        api.MapPost("/auth/google", async (GoogleLogin input, IConfiguration config, IGoogleTokenValidator validator,
            UserManager<IdentityUser> users, SignInManager<IdentityUser> signIn, TimeProvider clock, HttpContext http) =>
        {
            var clientId = ClientId(config);
            if (clientId is null) return Results.NotFound();
            if (string.IsNullOrWhiteSpace(input.Credential) || input.Credential.Length > MaxCredentialLength)
                return Results.Problem(statusCode: StatusCodes.Status401Unauthorized, detail: "Failed");

            GoogleIdentity? identity;
            try
            {
                identity = await validator.ValidateAsync(input.Credential, clientId);
            }
            catch (Exception e) when (e is HttpRequestException or TaskCanceledException)
            {
                // Google's signing keys could not be fetched: the token may be fine, so say "try later", not "wrong".
                return Results.Problem(statusCode: StatusCodes.Status503ServiceUnavailable,
                    detail: "Google sign-in is unavailable right now. Try again later.");
            }
            if (identity is null || !identity.EmailVerified || string.IsNullOrWhiteSpace(identity.Subject)
                || string.IsNullOrWhiteSpace(identity.Email))
                return Results.Problem(statusCode: StatusCodes.Status401Unauthorized, detail: "Failed");

            var user = await users.FindByLoginAsync(Provider, identity.Subject);
            if (user is null)
            {
                user = await users.FindByEmailAsync(identity.Email);
                if (user is null)
                {
                    user = new IdentityUser { UserName = identity.Email, Email = identity.Email, EmailConfirmed = true };
                    if (!(await users.CreateAsync(user)).Succeeded)
                        return Results.Problem(statusCode: StatusCodes.Status401Unauthorized, detail: "Failed");
                    // The app moves the guest's progress into an account only when the sign-in has just created it.
                    http.Response.Headers[CreatedHeader] = "true";
                }
                if (!(await users.AddLoginAsync(user, new UserLoginInfo(Provider, identity.Subject, Provider))).Succeeded)
                    return Results.Problem(statusCode: StatusCodes.Status401Unauthorized, detail: "Failed");
            }

            if (user.LockoutEnd is { } until && until > clock.GetUtcNow())
                return Results.Problem(statusCode: StatusCodes.Status403Forbidden, detail: "LockedOut");

            signIn.AuthenticationScheme = IdentityConstants.BearerScheme;
            await signIn.SignInAsync(user, isPersistent: false);
            // The bearer handler has written the token JSON, exactly as /api/login does.
            return Results.Empty;
        }).RequireRateLimiting(RateLimits.Register);
    }

    private static string? ClientId(IConfiguration config)
    {
        var id = config["Authentication:Google:ClientId"]?.Trim();
        return string.IsNullOrEmpty(id) ? null : id;
    }
}
