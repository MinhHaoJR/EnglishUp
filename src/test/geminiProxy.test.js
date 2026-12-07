import { afterEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../../api/gemini.js';

describe('Vercel Gemini US proxy handler', () => {
  const originalSecret = process.env.GEMINI_PROXY_SECRET;

  afterEach(() => {
    if (originalSecret === undefined) delete process.env.GEMINI_PROXY_SECRET;
    else process.env.GEMINI_PROXY_SECRET = originalSecret;
    vi.unstubAllGlobals();
  });

  it('rejects requests when proxy secret is missing, mismatched, or path is invalid', async () => {
    delete process.env.GEMINI_PROXY_SECRET;
    const unconfigured = await POST(
      new Request(
        'https://englishup-rose.vercel.app/api/gemini?path=v1beta/models/m:generateContent',
        {
          method: 'POST',
        },
      ),
    );
    expect(unconfigured.status).toBe(503);

    process.env.GEMINI_PROXY_SECRET = 'top-secret-token';
    const forbidden = await POST(
      new Request(
        'https://englishup-rose.vercel.app/api/gemini?path=v1beta/models/m:generateContent',
        {
          method: 'POST',
          headers: { 'x-gemini-proxy-secret': 'wrong', 'x-goog-api-key': 'AIza-test' },
        },
      ),
    );
    expect(forbidden.status).toBe(403);

    const badPath = await POST(
      new Request('https://englishup-rose.vercel.app/api/gemini?path=v1beta/files/secret', {
        method: 'POST',
        headers: {
          'x-gemini-proxy-secret': 'top-secret-token',
          'x-goog-api-key': 'AIza-test',
        },
      }),
    );
    expect(badPath.status).toBe(400);
  });

  it('forwards valid Gemini calls via rewrite query or direct subpath and streams SSE headers', async () => {
    process.env.GEMINI_PROXY_SECRET = 'top-secret-token';
    const fetchMock = vi.fn(async () => {
      return new Response('data: {"ok":true}\n\n', {
        status: 200,
        headers: { 'content-type': 'text/event-stream' },
      });
    });
    vi.stubGlobal('fetch', fetchMock);

    const response = await POST(
      new Request(
        'https://englishup-rose.vercel.app/api/gemini?path=v1beta/models/gemini-3.8-flash-tts:streamGenerateContent&alt=sse&ignore=1',
        {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'x-gemini-proxy-secret': 'top-secret-token',
            'x-goog-api-key': 'AIza-test-key',
          },
          body: '{"contents":[]}',
        },
      ),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/event-stream');
    expect(response.headers.get('cache-control')).toContain('no-store');
    expect(await response.text()).toBe('data: {"ok":true}\n\n');

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [target, init] = fetchMock.mock.calls[0];
    expect(target).toBe(
      'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash-tts:streamGenerateContent?alt=sse',
    );
    expect(init.headers['x-goog-api-key']).toBe('AIza-test-key');
    expect(init.headers['x-gemini-proxy-secret']).toBeUndefined();
  });
});
