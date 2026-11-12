const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

const columns = [
  ['tasks', 'titleEn', 'VARCHAR(255) NULL'],
  ['task_checklist_items', 'titleEn', 'VARCHAR(255) NULL'],
  ['advanced_records', 'titleEn', 'VARCHAR(200) NULL'],
  ['advanced_records', 'descriptionEn', 'VARCHAR(4000) NULL'],
];

async function upgrade(
  connection,
  apply = false,
  backupDirectory = 'deploy/backups',
) {
  const [presentTables] = await connection.query(
    'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()',
  );
  const tableNames = new Set(presentTables.map((row) => row.TABLE_NAME));
  for (const required of [
    'tasks',
    'task_checklist_items',
    'advanced_records',
  ]) {
    if (!tableNames.has(required))
      throw new Error('Work and advanced operations schema are required');
  }

  const [presentColumns] = await connection.query(
    'SELECT TABLE_NAME,COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN (?,?,?)',
    ['tasks', 'task_checklist_items', 'advanced_records'],
  );
  const existing = new Set(
    presentColumns.map((row) => `${row.TABLE_NAME}.${row.COLUMN_NAME}`),
  );
  const plan = columns
    .filter(([table, column]) => !existing.has(`${table}.${column}`))
    .map(
      ([table, column, definition]) =>
        `ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`,
    );
  if (!apply) return { ready: !plan.length, plan, applied: false };

  if (plan.length) {
    fs.mkdirSync(backupDirectory, { recursive: true });
    const schema = {};
    for (const table of new Set(columns.map(([name]) => name))) {
      const [rows] = await connection.query(`SHOW CREATE TABLE ${table}`);
      schema[table] = rows[0]['Create Table'];
    }
    fs.writeFileSync(
      path.join(
        backupDirectory,
        `bilingual-content-schema-${Date.now()}.json`,
      ),
      JSON.stringify(
        { createdAt: new Date().toISOString(), tables: schema, plan },
        null,
        2,
      ),
      { flag: 'wx', mode: 0o600 },
    );
    for (const statement of plan) await connection.query(statement);
  }
  return {
    ready: true,
    applied: !!plan.length,
    statements: plan.length,
    recordsDeleted: 0,
  };
}

if (require.main === module)
  (async () => {
    const file =
      process.argv.find((value) => value.startsWith('--env='))?.slice(6) ||
      '.env';
    const env = {
      ...dotenv.parse(fs.readFileSync(file)),
      ...process.env,
    };
    const connection = await mysql.createConnection({
      host: env.DB_HOST,
      port: Number(env.DB_PORT || 3306),
      user: env.DB_USERNAME,
      password: env.DB_PASSWORD,
      database: env.DB_DATABASE || env.DB_NAME,
      connectTimeout: 10000,
    });
    try {
      await connection.query('SET SESSION lock_wait_timeout=10');
      console.log(
        JSON.stringify(await upgrade(connection, process.argv.includes('--apply'))),
      );
    } finally {
      await connection.end();
    }
  })().catch((error) => {
    console.error(
      JSON.stringify({
        ready: false,
        code: error.code || 'SCHEMA_CHECK_FAILED',
        message: error.code ? 'Database operation failed' : error.message,
      }),
    );
    process.exitCode = 1;
  });

module.exports = { upgrade, columns };
