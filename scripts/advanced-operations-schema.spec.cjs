const { test } = require('node:test');
const assert = require('node:assert/strict');
const { upgrade, tables } = require('./advanced-operations-schema.cjs');

const required = [
  'users',
  'departments',
  'audit_events',
  'task_operations',
  'notifications',
  'organization_teams',
  'organization_members',
];

test('advanced schema planning is additive and does not apply DDL by default', async () => {
  assert.ok(Object.hasOwn(tables, 'advanced_automation_runs'));
  assert.match(
    tables.advanced_shift_occurrences,
    /UQ_advanced_shift_occurrence/,
  );
  assert.match(tables.advanced_shift_occurrences, /UQ_advanced_shift_task/);
  const statements = [];
  const connection = {
    query: async (sql) => {
      statements.push(sql);
      return [required.map((TABLE_NAME) => ({ TABLE_NAME })), []];
    },
  };
  const plan = await upgrade(connection);
  assert.equal(plan.applied, false);
  assert.equal(plan.ready, false);
  assert.equal(plan.plan.length, Object.keys(tables).length);
  assert.deepEqual(statements, [
    'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()',
  ]);
});

test('advanced schema requires the work foundation and organization prerequisites', async () => {
  const connection = {
    query: async () => [[{ TABLE_NAME: 'users' }], []],
  };
  await assert.rejects(upgrade(connection), /schema are required/);
});
