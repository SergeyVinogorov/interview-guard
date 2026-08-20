import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildSummary } from '../lib/report.js';
import { SEVERITY } from '../lib/severity.js';

// Ensures ANSI color codes never leak into these string assertions,
// regardless of whether the environment running the tests sets FORCE_COLOR.
process.env.NO_COLOR = '1';

const targetUrl = 'https://github.com/some-company/their-challenge-repo';

test('buildSummary: RED verdict leads with the do-not-run warning and lists RED reasons', () => {
  const findings = [
    { severity: SEVERITY.RED, message: 'Repo is 0 days old.' },
    { severity: SEVERITY.YELLOW, message: '0 stars and 0 forks.' },
  ];
  const text = buildSummary({ targetUrl, verdict: 'RED', findings });

  assert.match(text, /VERDICT: RED - do not clone, install, or run this locally\./);
  assert.match(text, /1 serious problem found:/);
  assert.match(text, /Repo is 0 days old\./);
  assert.match(text, /1 other suspicious signal found:/);
  assert.match(text, /0 stars and 0 forks\./);
  assert.match(text, new RegExp(`interview-guard sandbox ${targetUrl}`));
});

test('buildSummary: YELLOW verdict lists only YELLOW reasons, no RED section', () => {
  const findings = [{ severity: SEVERITY.YELLOW, message: 'Only 3 downloads last month.' }];
  const text = buildSummary({ targetUrl, verdict: 'YELLOW', findings });

  assert.match(text, /VERDICT: YELLOW - some suspicious signals, review before proceeding\./);
  assert.match(text, /Only 3 downloads last month\./);
  assert.doesNotMatch(text, /serious problem/);
});

test('buildSummary: GREEN verdict has no reason list, just the caution note', () => {
  const text = buildSummary({ targetUrl, verdict: 'GREEN', findings: [] });

  assert.match(text, /VERDICT: GREEN - no major red flags found\./);
  assert.match(text, /verify the recruiter\/company through a separate channel/);
});

test('buildSummary: truncates past 5 reasons and says how many more', () => {
  const findings = Array.from({ length: 8 }, (_, i) => ({ severity: SEVERITY.RED, message: `reason-${i}` }));
  const text = buildSummary({ targetUrl, verdict: 'RED', findings });

  assert.match(text, /reason-0/);
  assert.match(text, /reason-4/);
  assert.doesNotMatch(text, /reason-5/);
  assert.match(text, /\.\.\. and 3 more \(see details below\)\./);
});

test('buildSummary: singular vs plural wording ("1 serious problem" vs "2 serious problems")', () => {
  const one = buildSummary({ targetUrl, verdict: 'RED', findings: [{ severity: SEVERITY.RED, message: 'x' }] });
  assert.match(one, /1 serious problem found:/);

  const two = buildSummary({
    targetUrl,
    verdict: 'RED',
    findings: [
      { severity: SEVERITY.RED, message: 'x' },
      { severity: SEVERITY.RED, message: 'y' },
    ],
  });
  assert.match(two, /2 serious problems found:/);
});
