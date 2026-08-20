import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fetchPackageMetadata, fetchMonthlyDownloads, resolveLikelyVersion } from '../lib/npm-registry.js';
import { installFetchMock, jsonResponse, notFoundResponse } from './helpers.js';

test('fetchPackageMetadata: returns parsed metadata on success', async (t) => {
  t.after(installFetchMock(() => jsonResponse({ name: 'left-pad', 'dist-tags': { latest: '1.0.0' } })));

  const meta = await fetchPackageMetadata('left-pad');
  assert.equal(meta.name, 'left-pad');
});

test('fetchPackageMetadata: returns null for a package that does not exist', async (t) => {
  t.after(installFetchMock(() => notFoundResponse()));

  assert.equal(await fetchPackageMetadata('left-pad-9000-does-not-exist'), null);
});

test('fetchPackageMetadata: throws on a non-404 registry error', async (t) => {
  t.after(installFetchMock(() => new Response('boom', { status: 500 })));

  await assert.rejects(() => fetchPackageMetadata('left-pad'));
});

test('fetchMonthlyDownloads: returns the download count', async (t) => {
  t.after(installFetchMock(() => jsonResponse({ downloads: 12345, package: 'left-pad' })));

  assert.equal(await fetchMonthlyDownloads('left-pad'), 12345);
});

test('fetchMonthlyDownloads: returns null (not an error) when the endpoint fails', async (t) => {
  t.after(installFetchMock(() => new Response('nope', { status: 404 })));

  assert.equal(await fetchMonthlyDownloads('brand-new-pkg'), null);
});

test('fetchMonthlyDownloads: returns null when the response has no downloads field', async (t) => {
  t.after(installFetchMock(() => jsonResponse({})));

  assert.equal(await fetchMonthlyDownloads('left-pad'), null);
});

test('resolveLikelyVersion: reads dist-tags.latest', () => {
  assert.equal(resolveLikelyVersion({ 'dist-tags': { latest: '2.3.4' } }), '2.3.4');
});

test('resolveLikelyVersion: null when metadata or dist-tags is missing', () => {
  assert.equal(resolveLikelyVersion({}), null);
  assert.equal(resolveLikelyVersion(null), null);
});
