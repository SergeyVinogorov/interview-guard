import { test } from 'node:test';
import assert from 'node:assert/strict';
import { queryOsv } from '../lib/osv.js';
import { installFetchMock, jsonResponse } from './helpers.js';

test('queryOsv: returns advisories when present', async (t) => {
  t.after(installFetchMock(() => jsonResponse({ vulns: [{ id: 'GHSA-xxxx' }] })));

  const vulns = await queryOsv('left-pad', '1.0.0');
  assert.equal(vulns.length, 1);
  assert.equal(vulns[0].id, 'GHSA-xxxx');
});

test('queryOsv: returns an empty array when the response has no vulns field', async (t) => {
  t.after(installFetchMock(() => jsonResponse({})));

  assert.deepEqual(await queryOsv('left-pad', '1.0.0'), []);
});

test('queryOsv: includes the version in the request body when given', async (t) => {
  t.after(
    installFetchMock(async (url, init) => {
      const body = JSON.parse(init.body);
      assert.deepEqual(body, { version: '1.0.0', package: { name: 'left-pad', ecosystem: 'npm' } });
      return jsonResponse({ vulns: [] });
    }),
  );

  await queryOsv('left-pad', '1.0.0');
});

test('queryOsv: omits version from the request body when not given', async (t) => {
  t.after(
    installFetchMock(async (url, init) => {
      const body = JSON.parse(init.body);
      assert.deepEqual(body, { package: { name: 'left-pad', ecosystem: 'npm' } });
      return jsonResponse({ vulns: [] });
    }),
  );

  await queryOsv('left-pad', undefined);
});

test('queryOsv: throws on a non-ok response', async (t) => {
  t.after(installFetchMock(() => new Response('boom', { status: 500 })));

  await assert.rejects(() => queryOsv('left-pad', '1.0.0'));
});
