// Shared test helpers. Every module under test calls the global `fetch`
// directly (no wrapper/client library), so mocking it is a matter of
// swapping `globalThis.fetch` for the duration of a test - no dependency
// needed. Node's built-in `Response` (global since Node 18) builds
// realistic fetch responses (status, headers, .json()).

export function installFetchMock(router) {
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init) => router(String(input), init);
  return () => {
    globalThis.fetch = original;
  };
}

export function jsonResponse(body, init = {}) {
  return new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
    ...init,
  });
}

export function notFoundResponse() {
  return new Response('Not Found', { status: 404 });
}

export function captureConsole() {
  const lines = [];
  const original = console.log;
  console.log = (...args) => lines.push(args.join(' '));
  return {
    lines,
    text: () => lines.join('\n'),
    restore: () => {
      console.log = original;
    },
  };
}

export function daysAgoIso(n) {
  return new Date(Date.now() - n * 24 * 60 * 60 * 1000).toISOString();
}

export function base64(text) {
  return Buffer.from(text, 'utf8').toString('base64');
}
