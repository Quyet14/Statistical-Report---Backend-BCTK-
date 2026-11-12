const { test } = require('node:test');
const assert = require('node:assert/strict');
const { upgrade } = require('../scripts/bilingual-content-schema.cjs');

test('bilingual schema check plans optional English content columns only', async () => {
  const queries = [];
  const connection = {
    query: async (sql) => {
      queries.push(sql);
      if (sql.startsWith('SELECT TABLE_NAME FROM')) {
        return [
          [
            { TABLE_NAME: 'tasks' },
            { TABLE_NAME: 'task_checklist_items' },
            { TABLE_NAME: 'advanced_records' },
          ],
        ];
      }
      return [[
        { TABLE_NAME: 'tasks', COLUMN_NAME: 'title' },
        { TABLE_NAME: 'task_checklist_items', COLUMN_NAME: 'title' },
        { TABLE_NAME: 'advanced_records', COLUMN_NAME: 'title' },
        { TABLE_NAME: 'advanced_records', COLUMN_NAME: 'description' },
      ]];
    },
  };
  const result = await upgrade(connection, false);
  assert.equal(result.ready, false);
  assert.equal(result.applied, false);
  assert.equal(result.plan.length, 4);
  assert.ok(result.plan.some((sql) => /tasks ADD COLUMN titleEn/.test(sql)));
  assert.ok(
    result.plan.some((sql) =>
      /task_checklist_items ADD COLUMN titleEn/.test(sql),
    ),
  );
  assert.ok(
    result.plan.some((sql) =>
      /advanced_records ADD COLUMN descriptionEn/.test(sql),
    ),
  );
  assert.equal(queries.length, 2);
});

test('bilingual schema check requires the existing content tables', async () => {
  const connection = {
    query: async () => [[{ TABLE_NAME: 'tasks' }]],
  };
  await assert.rejects(
    upgrade(connection, false),
    /Work and advanced operations schema are required/,
  );
});
