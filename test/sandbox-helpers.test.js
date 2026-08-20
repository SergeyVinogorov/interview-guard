import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectNodeMajor, listScripts, detectDevPort, buildDockerfile, buildRunScript } from '../lib/sandbox.js';

test('detectNodeMajor: reads the major version out of an engines.node range', () => {
  assert.equal(detectNodeMajor({ engines: { node: '>=18.0.0' } }), 18);
  assert.equal(detectNodeMajor({ engines: { node: '^20.11' } }), 20);
});

test('detectNodeMajor: falls back to the default when engines.node is absent', () => {
  assert.equal(detectNodeMajor({}), 20);
  assert.equal(detectNodeMajor(null), 20);
});

test('listScripts: lists script names, empty when there are none', () => {
  assert.deepEqual(listScripts({ scripts: { build: 'tsc', test: 'vitest' } }), ['build', 'test']);
  assert.deepEqual(listScripts({}), []);
  assert.deepEqual(listScripts(null), []);
});

test('detectDevPort: reads an explicit --port flag', () => {
  assert.equal(detectDevPort({ scripts: { start: 'next start --port 4000' } }), 4000);
});

test('detectDevPort: reads a -p flag', () => {
  assert.equal(detectDevPort({ scripts: { start: 'serve -p 8080' } }), 8080);
});

test('detectDevPort: reads a PORT= env assignment', () => {
  assert.equal(detectDevPort({ scripts: { start: 'PORT=5000 node server.js' } }), 5000);
});

test('detectDevPort: defaults a vite project to 5173 with no explicit port', () => {
  assert.equal(detectDevPort({ scripts: { dev: 'vite' }, dependencies: { vite: '^5.0.0' } }), 5173);
});

test('detectDevPort: falls back to 3000 with no signal at all', () => {
  assert.equal(detectDevPort({}), 3000);
});

test('detectDevPort: an explicit port flag wins over the vite default', () => {
  assert.equal(
    detectDevPort({ scripts: { dev: 'vite --port 4321' }, dependencies: { vite: '^5.0.0' } }),
    4321,
  );
});

test('buildDockerfile: never emits a CMD that auto-runs the cloned repo', () => {
  const dockerfile = buildDockerfile({
    cloneUrl: 'https://github.com/acme/challenge.git',
    nodeMajor: 20,
    packageManager: { name: 'npm', setupLines: [], installCmd: 'npm ci' },
    scripts: ['build', 'start'],
    hasPackageJson: true,
    devPort: 3000,
  });

  assert.match(dockerfile, /CMD \["bash"\]/);
  assert.doesNotMatch(dockerfile, /CMD.*npm (run|start)/);
  assert.match(dockerfile, /RUN npm ci/);
  assert.match(dockerfile, /USER node/);
});

test('buildDockerfile: skips the install step entirely with no package.json', () => {
  const dockerfile = buildDockerfile({
    cloneUrl: 'https://github.com/acme/challenge.git',
    nodeMajor: 20,
    packageManager: null,
    scripts: [],
    hasPackageJson: false,
    devPort: 3000,
  });

  assert.doesNotMatch(dockerfile, /RUN npm/);
  assert.match(dockerfile, /nothing to install automatically/);
});

test('buildRunScript: never bind-mounts the host and only publishes to localhost', () => {
  const script = buildRunScript({ imageName: 'interview-guard-sandbox-acme-challenge', devPort: 3000 });

  assert.doesNotMatch(script, /-v\s|--volume/);
  assert.match(script, /-p "127\.0\.0\.1:\$DEV_PORT:\$DEV_PORT"/);
  assert.match(script, /--rm/);
  assert.match(script, /--cap-drop=ALL/);
});
