const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

async function main() {
  const envArg = process.argv.find((arg) => arg.startsWith('--env='));
  const env = {
    ...dotenv.parse(fs.readFileSync(envArg ? envArg.slice(6) : '.env')),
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
    await connection.query('SET SESSION lock_wait_timeout = 10');
    const [tables] = await connection.query(
      "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('users','departments','branches','audit_events')",
    );
    const tableNames = new Set(tables.map((row) => row.TABLE_NAME));
    for (const name of ['users', 'departments', 'branches', 'audit_events'])
      if (!tableNames.has(name))
        throw new Error(`Required table ${name} is missing`);

    const [columns] = await connection.query(
      "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users'",
    );
    const hasEmployeeCode = columns.some(
      (row) => row.COLUMN_NAME === 'employeeCode',
    );
    const hasMustChangePassword = columns.some(
      (row) => row.COLUMN_NAME === 'mustChangePassword',
    );
    const [indexes] = await connection.query(
      "SELECT INDEX_NAME,NON_UNIQUE,GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) AS fields FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' GROUP BY INDEX_NAME,NON_UNIQUE",
    );
    const plan = [];
    if (!hasMustChangePassword)
      plan.push(
        'ALTER TABLE users ADD COLUMN mustChangePassword BOOLEAN NOT NULL DEFAULT false',
      );
    if (!hasEmployeeCode)
      plan.push(
        'ALTER TABLE users ADD COLUMN employeeCode VARCHAR(64) NULL AFTER email',
      );
    if (
      !indexes.some(
        (row) =>
          Number(row.NON_UNIQUE) === 0 && row.fields === 'employeeCode',
      )
    ) {
      if (hasEmployeeCode) {
        const [duplicates] = await connection.query(
          "SELECT COUNT(*) AS count FROM (SELECT UPPER(employeeCode) FROM users WHERE employeeCode IS NOT NULL AND employeeCode<>'' GROUP BY UPPER(employeeCode) HAVING COUNT(*)>1) AS duplicate_groups",
        );
        if (Number(duplicates[0].count))
          throw new Error(
            'Duplicate employee codes need manual review; no data was changed',
          );
      }
      plan.push(
        'ALTER TABLE users ADD UNIQUE INDEX UQ_users_employeeCode (employeeCode), ALGORITHM=INPLACE, LOCK=NONE',
      );
    }

    if (!process.argv.includes('--apply')) {
      console.log(JSON.stringify({ ready: plan.length === 0, plan, applied: false }));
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

    const backupDirectory = path.resolve('deploy/backups');
    fs.mkdirSync(backupDirectory, { recursive: true, mode: 0o700 });
    const backup = {
      createdAt: new Date().toISOString(),
      tables: {},
      plan,
      recordsDeleted: 0,
    };
    for (const name of ['users', 'departments', 'branches', 'audit_events']) {
      const [schema] = await connection.query(
        `SHOW CREATE TABLE \`${name}\``,
      );
      backup.tables[name] = schema[0]['Create Table'];
    }
    const backupPath = path.join(
      backupDirectory,
      `employee-import-schema-${Date.now()}.json`,
    );
    fs.writeFileSync(backupPath, JSON.stringify(backup, null, 2), {
      flag: 'wx',
      mode: 0o600,
    });
    for (const statement of plan) await connection.query(statement);
    console.log(
      JSON.stringify({
        ready: true,
        applied: true,
        statements: plan.length,
        schemaBackup: backupPath,
        recordsDeleted: 0,
      }),
    );
  } finally {
    await connection.end();
  }
}

main().catch((error) => {
  console.error(
    JSON.stringify({
      ready: false,
      code: error.code || 'PREFLIGHT_FAILED',
      message: error.code
        ? 'Database operation failed; inspect server logs without exposing credentials'
        : error.message,
    }),
  );
  process.exitCode = 1;
});
