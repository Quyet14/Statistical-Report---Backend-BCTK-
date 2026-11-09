const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

const table =
  'CREATE TABLE IF NOT EXISTS task_evidence(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,taskId INT NOT NULL,uploaderId INT NOT NULL,originalName VARCHAR(180) NOT NULL,mimeType VARCHAR(40) NOT NULL,byteSize INT NOT NULL,storageKey CHAR(40) NOT NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY UQ_evidence_storage(storageKey),INDEX IX_evidence_task(taskId,id),INDEX IX_evidence_uploader(uploaderId,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4';

async function main() {
  const envArg = process.argv.find((arg) => arg.startsWith('--env='));
  const file = envArg ? envArg.slice(6) : '.env';
  const env = {
    ...dotenv.parse(fs.readFileSync(file)),
    ...process.env,
  };
  const db = await mysql.createConnection({
    host: env.DB_HOST,
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USERNAME,
    password: env.DB_PASSWORD,
    database: env.DB_DATABASE || env.DB_NAME,
    connectTimeout: 10000,
  });
  try {
    await db.query('SET SESSION lock_wait_timeout=10');
    const [present] = await db.query(
      "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()",
    );
    const names = new Set(present.map((row) => row.TABLE_NAME));
    for (const required of [
      'tasks',
      'users',
      'task_operations',
      'audit_events',
    ])
      if (!names.has(required))
        throw new Error(
          `Required work foundation table ${required} is missing`,
        );
    const plan = names.has('task_evidence') ? [] : [table];
    if (!process.argv.includes('--apply')) {
      console.log(
        JSON.stringify({ ready: plan.length === 0, plan, applied: false }),
      );
      return;
    }
    if (!plan.length) {
      console.log(
        JSON.stringify({
          ready: true,
          applied: false,
          reason: 'Already up to date',
        }),
      );
      return;
    }
    const directory = path.resolve('deploy/backups');
    fs.mkdirSync(directory, { recursive: true, mode: 0o700 });
    const tables = {};
    for (const name of ['tasks', 'users', 'task_operations', 'audit_events']) {
      const [schema] = await db.query(`SHOW CREATE TABLE \`${name}\``);
      tables[name] = schema[0]['Create Table'];
    }
    const backupPath = path.join(
      directory,
      `task-evidence-schema-${Date.now()}.json`,
    );
    fs.writeFileSync(
      backupPath,
      JSON.stringify(
        {
          createdAt: new Date().toISOString(),
          tables,
          plan,
          recordsDeleted: 0,
        },
        null,
        2,
      ),
      { flag: 'wx', mode: 0o600 },
    );
    await db.query(table);
    console.log(
      JSON.stringify({
        ready: true,
        applied: true,
        statements: 1,
        schemaBackup: backupPath,
        recordsDeleted: 0,
      }),
    );
  } finally {
    await db.end();
  }
}

main().catch((error) => {
  console.error(
    JSON.stringify({
      ready: false,
      code: error.code || 'SCHEMA_CHECK_FAILED',
      message: error.code
        ? 'Database operation failed; inspect server logs without exposing credentials'
        : error.message,
    }),
  );
  process.exitCode = 1;
});
