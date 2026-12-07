export const maxDuration = 60;

const GEMINI_ORIGIN = 'https://generativelanguage.googleapis.com';
const ALLOWED_SUBPATH =
  /^v1beta\/models\/[A-Za-z0-9._-]+:(generateContent|streamGenerateContent|batchEmbedContents|embedContent)$/;

function constantTimeEqual(a, b) {
  const bytesA = new TextEncoder().encode(a);
  const bytesB = new TextEncoder().encode(b);
  if (bytesA.length !== bytesB.length) return false;
  let diff = 0;
  for (let i = 0; i < bytesA.length; i++) {
    diff |= bytesA[i] ^ bytesB[i];
  }
  return diff === 0;
}

function jsonError(status, code, message) {
  return Response.json(
    { error: { code: status, status: code, message } },
    { status, headers: { 'Cache-Control': 'no-store' } },
  );
}

function extractSubpath(incomingUrl) {
  const fromQuery = incomingUrl.searchParams
    .getAll('path')
    .filter(Boolean)
    .join('/')
    .replace(/^\/+/, '');
  if (fromQuery) return fromQuery;
  if (incomingUrl.pathname.startsWith('/api/gemini/')) {
    return incomingUrl.pathname.slice('/api/gemini/'.length);
  }
  return '';
}

export async function POST(request) {
  const expectedSecret = process.env.GEMINI_PROXY_SECRET?.trim();
  if (!expectedSecret) {
    return jsonError(503, 'PROXY_UNCONFIGURED', 'Gemini proxy secret is not configured.');
  }

  const providedSecret = request.headers.get('x-gemini-proxy-secret')?.trim() ?? '';
  if (!providedSecret || !constantTimeEqual(providedSecret, expectedSecret)) {
    return jsonError(403, 'PROXY_FORBIDDEN', 'Invalid proxy secret.');
  }

  const apiKey = request.headers.get('x-goog-api-key')?.trim();
  if (!apiKey) {
    return jsonError(400, 'MISSING_API_KEY', 'Missing x-goog-api-key header.');
  }

  const incomingUrl = new URL(request.url);
  const subpath = extractSubpath(incomingUrl);
  if (!ALLOWED_SUBPATH.test(subpath)) {
    return jsonError(400, 'INVALID_PATH', 'Unsupported Gemini endpoint path.');
  }

  const query = incomingUrl.searchParams.get('alt') === 'sse' ? '?alt=sse' : '';
  const targetUrl = `${GEMINI_ORIGIN}/${subpath}${query}`;
  const body = await request.arrayBuffer();

  let upstream;
  try {
    upstream = await fetch(targetUrl, {
      method: 'POST',
      headers: {
        'Content-Type': request.headers.get('content-type') || 'application/json',
        'x-goog-api-key': apiKey,
      },
      body,
      signal: request.signal,
    });
  } catch (error) {
    if (request.signal?.aborted) {
      return jsonError(499, 'CLIENT_CLOSED', 'Request aborted.');
    }
    return jsonError(
      502,
      'PROXY_UPSTREAM_ERROR',
      error instanceof Error ? error.message : 'Upstream fetch failed.',
    );
  }

  const responseHeaders = new Headers();
  const contentType = upstream.headers.get('content-type');
  if (contentType) responseHeaders.set('Content-Type', contentType);
  responseHeaders.set('Cache-Control', 'no-cache, no-store, no-transform');
  responseHeaders.set('X-Accel-Buffering', 'no');

  return new Response(upstream.body, {
    status: upstream.status,
    headers: responseHeaders,
  });
}
