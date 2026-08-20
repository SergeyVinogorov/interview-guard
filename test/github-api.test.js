import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchRepoData, fetchRecentCommits, fetchOwnerData, fetchRepoFile, GithubApiError } from '../lib/github.js';
import { installFetchMock, jsonResponse, notFoundResponse, base64 } from './helpers.js';

test('fetchRepoData: returns the parsed repo JSON on success', async (t) => {
  t.after(
    installFetchMock((url) => {
      assert.equal(url, 'https://api.github.com/repos/acme/challenge');
      return jsonResponse({ full_name: 'acme/challenge', stargazers_count: 3 });
    }),
  );

  const data = await fetchRepoData('acme', 'challenge');
  assert.equal(data.full_name, 'acme/challenge');
});

test('fetchRepoData: throws a 404 GithubApiError for a missing repo', async (t) => {
  t.after(installFetchMock(() => notFoundResponse()));

  await assert.rejects(() => fetchRepoData('acme', 'ghost'), (err) => {
    assert.ok(err instanceof GithubApiError);
    assert.equal(err.status, 404);
    return true;
  });
});

test('fetchRepoData: throws a rate-limit GithubApiError when GitHub says so via headers', async (t) => {
  t.after(
    installFetchMock(
      () =>
        new Response('rate limited', {
          status: 403,
          headers: { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '9999999999' },
        }),
    ),
  );

  await assert.rejects(() => fetchRepoData('acme', 'challenge'), (err) => {
    assert.ok(err instanceof GithubApiError);
    assert.equal(err.status, 403);
    assert.match(err.message, /rate limit exceeded/);
    return true;
  });
});

test('fetchRepoData: a 403 that is not rate-limiting still surfaces as a generic API error', async (t) => {
  t.after(installFetchMock(() => new Response('forbidden', { status: 403 })));

  await assert.rejects(() => fetchRepoData('acme', 'challenge'), (err) => {
    assert.ok(err instanceof GithubApiError);
    assert.doesNotMatch(err.message, /rate limit/);
    return true;
  });
});

test('fetchRecentCommits: passes the default branch through as the sha query param', async (t) => {
  t.after(
    installFetchMock((url) => {
      assert.match(url, /sha=main/);
      return jsonResponse([{ sha: 'abc' }]);
    }),
  );

  const commits = await fetchRecentCommits('acme', 'challenge', 'main');
  assert.equal(commits.length, 1);
});

test('fetchOwnerData: returns the parsed owner JSON', async (t) => {
  t.after(installFetchMock(() => jsonResponse({ login: 'acme', type: 'Organization' })));

  const owner = await fetchOwnerData('acme');
  assert.equal(owner.type, 'Organization');
});

test('fetchRepoFile: decodes base64 file content', async (t) => {
  t.after(installFetchMock(() => jsonResponse({ content: base64('{"name":"challenge"}') })));

  const text = await fetchRepoFile('acme', 'challenge', 'package.json');
  assert.equal(text, '{"name":"challenge"}');
});

test('fetchRepoFile: returns null (not an error) when the file does not exist', async (t) => {
  t.after(installFetchMock(() => notFoundResponse()));

  const text = await fetchRepoFile('acme', 'challenge', 'pnpm-lock.yaml');
  assert.equal(text, null);
});

test('fetchRepoFile: returns null when the path is actually a directory', async (t) => {
  t.after(installFetchMock(() => jsonResponse([{ name: 'src' }])));

  const text = await fetchRepoFile('acme', 'challenge', 'src');
  assert.equal(text, null);
});

test('fetchRepoFile: still throws non-404 errors instead of swallowing them', async (t) => {
  t.after(installFetchMock(() => new Response('boom', { status: 500 })));

  await assert.rejects(() => fetchRepoFile('acme', 'challenge', 'package.json'));
});
