import { test } from 'node:test';
import assert from 'node:assert/strict';
import { generateSandbox } from '../lib/sandbox.js';
import { installFetchMock, jsonResponse, notFoundResponse, base64 } from './helpers.js';

// generateSandbox() calls fetchRepoFile() (lib/github.js) three times to
// probe for a lockfile, then once more for package.json - all through the
// GitHub "contents" API. Route on the requested path.
function routeByContentsPath(files) {
  return (url) => {
    const match = url.match(/\/contents\/([^?]+)/);
    const path = match ? decodeURIComponent(match[1]) : null;
    if (path in files) return jsonResponse({ content: base64(files[path]) });
    return notFoundResponse();
  };
}

test('generateSandbox: detects npm from a package-lock.json', async (t) => {
  t.after(
    installFetchMock(
      routeByContentsPath({
        'package-lock.json': '{}',
        'package.json': JSON.stringify({ engines: { node: '>=18' }, scripts: { start: 'node server.js' } }),
      }),
    ),
  );

  const result = await generateSandbox({ owner: 'acme', repo: 'challenge' });
  assert.equal(result.packageManagerName, 'npm');
  assert.match(result.dockerfile, /RUN npm ci/);
});

test('generateSandbox: prefers pnpm when a pnpm-lock.yaml is present', async (t) => {
  t.after(
    installFetchMock(
      routeByContentsPath({
        'pnpm-lock.yaml': 'lockfileVersion: 6',
        'package.json': '{}',
      }),
    ),
  );

  const result = await generateSandbox({ owner: 'acme', repo: 'challenge' });
  assert.equal(result.packageManagerName, 'pnpm');
  assert.match(result.dockerfile, /corepack enable/);
});

test('generateSandbox: detects yarn from a yarn.lock', async (t) => {
  t.after(
    installFetchMock(
      routeByContentsPath({
        'yarn.lock': '# yarn lockfile v1',
        'package.json': '{}',
      }),
    ),
  );

  const result = await generateSandbox({ owner: 'acme', repo: 'challenge' });
  assert.equal(result.packageManagerName, 'yarn');
});

test('generateSandbox: no lockfile at all still falls back to npm install', async (t) => {
  t.after(installFetchMock(routeByContentsPath({ 'package.json': '{}' })));

  const result = await generateSandbox({ owner: 'acme', repo: 'challenge' });
  assert.equal(result.packageManagerName, 'npm');
  assert.match(result.dockerfile, /RUN npm install/);
});

test('generateSandbox: no package.json at all - no package manager, no install step', async (t) => {
  t.after(installFetchMock(() => notFoundResponse()));

  const result = await generateSandbox({ owner: 'acme', repo: 'challenge' });
  assert.equal(result.hasPackageJson, false);
  assert.equal(result.packageManagerName, null);
  assert.doesNotMatch(result.dockerfile, /RUN (npm|pnpm|yarn)/);
});

test('generateSandbox: a malformed package.json is treated like an empty one, not a crash', async (t) => {
  t.after(installFetchMock(routeByContentsPath({ 'package.json': '{ not valid json' })));

  const result = await generateSandbox({ owner: 'acme', repo: 'challenge' });
  assert.equal(result.hasPackageJson, true);
  assert.equal(result.nodeMajor, 20);
});

test('generateSandbox: image name is filesystem/docker-tag safe', async (t) => {
  t.after(installFetchMock(() => notFoundResponse()));

  const result = await generateSandbox({ owner: 'Some.Org', repo: 'Their_Repo!' });
  assert.match(result.imageName, /^[a-z0-9._-]+$/);
});
