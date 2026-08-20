import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseGithubUrl } from '../lib/github.js';

test('parseGithubUrl: plain owner/repo URL', () => {
  assert.deepEqual(parseGithubUrl('https://github.com/acme/challenge'), { owner: 'acme', repo: 'challenge' });
});

test('parseGithubUrl: tolerates a trailing slash', () => {
  assert.deepEqual(parseGithubUrl('https://github.com/acme/challenge/'), { owner: 'acme', repo: 'challenge' });
});

test('parseGithubUrl: strips a .git suffix', () => {
  assert.deepEqual(parseGithubUrl('https://github.com/acme/challenge.git'), { owner: 'acme', repo: 'challenge' });
});

test('parseGithubUrl: tolerates extra path segments like /tree/<branch>', () => {
  assert.deepEqual(parseGithubUrl('https://github.com/acme/challenge/tree/main'), {
    owner: 'acme',
    repo: 'challenge',
  });
});

test('parseGithubUrl: rejects a non-github.com host', () => {
  assert.throws(() => parseGithubUrl('https://gitlab.com/acme/challenge'), /not a github\.com URL/);
});

test('parseGithubUrl: rejects a lookalike host (github.com.evil.com)', () => {
  assert.throws(() => parseGithubUrl('https://github.com.evil.com/acme/challenge'), /not a github\.com URL/);
});

test('parseGithubUrl: rejects a URL with no owner/repo path', () => {
  assert.throws(() => parseGithubUrl('https://github.com/acme'), /Could not find an owner\/repo/);
});

test('parseGithubUrl: rejects a non-URL string', () => {
  assert.throws(() => parseGithubUrl('not a url'), /not a valid URL/);
});
