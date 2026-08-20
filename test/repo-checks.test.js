import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  checkRepoAge,
  checkPopularity,
  checkCommitActivity,
  checkOwnerType,
  checkOwnerAccountAge,
} from '../lib/checks/repo-checks.js';
import { SEVERITY } from '../lib/severity.js';
import { daysAgoIso } from './helpers.js';

test('checkRepoAge: RED well under 7 days', () => {
  assert.equal(checkRepoAge({ created_at: daysAgoIso(1) }).severity, SEVERITY.RED);
});

test('checkRepoAge: RED at 6 days (just under the 7-day boundary)', () => {
  assert.equal(checkRepoAge({ created_at: daysAgoIso(6) }).severity, SEVERITY.RED);
});

test('checkRepoAge: YELLOW at exactly 7 days (boundary flips here)', () => {
  assert.equal(checkRepoAge({ created_at: daysAgoIso(7) }).severity, SEVERITY.YELLOW);
});

test('checkRepoAge: YELLOW at 29 days (just under the 30-day boundary)', () => {
  assert.equal(checkRepoAge({ created_at: daysAgoIso(29) }).severity, SEVERITY.YELLOW);
});

test('checkRepoAge: INFO at exactly 30 days (boundary flips here)', () => {
  assert.equal(checkRepoAge({ created_at: daysAgoIso(30) }).severity, SEVERITY.INFO);
});

test('checkRepoAge: INFO well past 30 days', () => {
  assert.equal(checkRepoAge({ created_at: daysAgoIso(400) }).severity, SEVERITY.INFO);
});

test('checkPopularity: YELLOW when both stars and forks are zero', () => {
  const f = checkPopularity({ stargazers_count: 0, forks_count: 0 });
  assert.equal(f.severity, SEVERITY.YELLOW);
});

test('checkPopularity: INFO when only one of stars/forks is nonzero', () => {
  assert.equal(checkPopularity({ stargazers_count: 0, forks_count: 1 }).severity, SEVERITY.INFO);
  assert.equal(checkPopularity({ stargazers_count: 5, forks_count: 0 }).severity, SEVERITY.INFO);
});

test('checkCommitActivity: RED under 2 commits', () => {
  assert.equal(checkCommitActivity([{}]).severity, SEVERITY.RED);
  assert.equal(checkCommitActivity([]).severity, SEVERITY.RED);
});

test('checkCommitActivity: YELLOW at exactly 2 commits (boundary flips here)', () => {
  assert.equal(checkCommitActivity([{}, {}]).severity, SEVERITY.YELLOW);
});

test('checkCommitActivity: YELLOW at 4 commits', () => {
  assert.equal(checkCommitActivity(new Array(4).fill({})).severity, SEVERITY.YELLOW);
});

test('checkCommitActivity: INFO at exactly 5 commits (boundary flips here)', () => {
  assert.equal(checkCommitActivity(new Array(5).fill({})).severity, SEVERITY.INFO);
});

test('checkCommitActivity: labels a 100-commit sample as "100+"', () => {
  const f = checkCommitActivity(new Array(100).fill({}));
  assert.equal(f.severity, SEVERITY.INFO);
  assert.match(f.message, /100\+/);
});

test('checkOwnerType: reports Organization vs individual account', () => {
  assert.match(checkOwnerType({ login: 'acme', type: 'Organization' }).message, /an Organization/);
  assert.match(checkOwnerType({ login: 'bob', type: 'User' }).message, /individual User account/);
});

test('checkOwnerAccountAge: YELLOW under 30 days old', () => {
  assert.equal(checkOwnerAccountAge({ login: 'bob', created_at: daysAgoIso(5) }).severity, SEVERITY.YELLOW);
});

test('checkOwnerAccountAge: INFO at exactly 30 days (boundary flips here)', () => {
  assert.equal(checkOwnerAccountAge({ login: 'bob', created_at: daysAgoIso(30) }).severity, SEVERITY.INFO);
});
