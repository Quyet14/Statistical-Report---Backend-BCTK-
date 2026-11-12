const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

const table =
  "CREATE TABLE IF NOT EXISTS ui_strings(id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,stringKey VARCHAR(160) NOT NULL,locale VARCHAR(12) NOT NULL,text TEXT NOT NULL,sourceHash CHAR(40) NOT NULL,reviewed BOOLEAN NOT NULL DEFAULT false,updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,UNIQUE KEY UQ_ui_strings_key_locale(stringKey,locale),INDEX IX_ui_strings_locale(locale)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4";

async function upgrade(connection, apply = false, backupDirectory = 'deploy/backups') {
  const [present] = await connection.query(
    "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='ui_strings'",
  );
  const plan = present.length ? [] : [table];
  if (!apply) return { ready: !plan.length, plan, applied: false };
  if (plan.length) {
    fs.mkdirSync(backupDirectory, { recursive: true });
    fs.writeFileSync(
      path.join(backupDirectory, `i18n-schema-${Date.now()}.json`),
      JSON.stringify(
        { createdAt: new Date().toISOString(), tables: {}, plan },
        null,
        2,
      ),
      { flag: 'wx', mode: 0o600 },
    );
    for (const sql of plan) await connection.query(sql);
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
        code: error.code || 'SCHEMA_NOT_READY',
        message: error.code ? 'Database operation failed' : error.message,
      }),
    );
    process.exitCode = 1;
  });

module.exports = { upgrade, table };
