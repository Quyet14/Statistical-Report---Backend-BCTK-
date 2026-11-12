const { test } = require('node:test');
const assert = require('node:assert/strict');
const { upgrade } = require('../scripts/i18n-schema.cjs');

test('i18n schema check reports the UI translation cache table without applying it', async () => {
  let calls = 0;
  const connection = {
    query: async () => {
      calls++;
      return [[]];
    },
  };

  const result = await upgrade(connection, false);

  assert.equal(result.ready, false);
  assert.equal(result.applied, false);
  assert.equal(result.plan.length, 1);
  assert.match(result.plan[0], /CREATE TABLE IF NOT EXISTS ui_strings/);
  assert.equal(calls, 1);
});

test('i18n schema check is ready when the cache table already exists', async () => {
  const connection = { query: async () => [[{ TABLE_NAME: 'ui_strings' }]] };
  assert.deepEqual(await upgrade(connection, false), {
    ready: true,
    plan: [],
    applied: false,
  });
});
