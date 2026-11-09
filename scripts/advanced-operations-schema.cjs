const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

const tables = {
  advanced_records:
    "CREATE TABLE IF NOT EXISTS advanced_records(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,kind ENUM('sop','shift','training','inspection','okr','automation','survey') NOT NULL,departmentId INT NOT NULL,ownerId INT NULL,createdById INT NOT NULL,title VARCHAR(200) NOT NULL,description VARCHAR(4000) NULL,status ENUM('draft','published','paused','completed','closed') NOT NULL DEFAULT 'draft',version INT NOT NULL DEFAULT 1,payload JSON NOT NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,INDEX IX_advanced_department(departmentId,kind,status,updatedAt),INDEX IX_advanced_owner(ownerId,kind,status)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
  advanced_record_versions:
    'CREATE TABLE IF NOT EXISTS advanced_record_versions(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,recordId BIGINT NOT NULL,version INT NOT NULL,snapshot JSON NOT NULL,actorId INT NOT NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY UQ_advanced_version(recordId,version),INDEX IX_advanced_version_record(recordId,createdAt)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  advanced_acknowledgements:
    'CREATE TABLE IF NOT EXISTS advanced_acknowledgements(recordId BIGINT NOT NULL,version INT NOT NULL,userId INT NOT NULL,acknowledgedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(recordId,version,userId),INDEX IX_advanced_ack_user(userId,acknowledgedAt)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  advanced_survey_responses:
    'CREATE TABLE IF NOT EXISTS advanced_survey_responses(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,recordId BIGINT NOT NULL,userId INT NOT NULL,answers JSON NOT NULL,submittedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY UQ_advanced_response(recordId,userId),INDEX IX_advanced_response_record(recordId,submittedAt)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  advanced_alerts:
    'CREATE TABLE IF NOT EXISTS advanced_alerts(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,recordId BIGINT NOT NULL,userId INT NOT NULL,alertType VARCHAR(40) NOT NULL,message VARCHAR(500) NOT NULL,readAt DATETIME NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY UQ_advanced_alert_record_user_type(recordId,userId,alertType),INDEX IX_advanced_alert_user(userId,readAt,createdAt)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  advanced_automation_runs:
    "CREATE TABLE IF NOT EXISTS advanced_automation_runs(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,ruleId BIGINT NOT NULL,departmentId INT NOT NULL,status ENUM('success','failed') NOT NULL,evaluatedTaskCount INT UNSIGNED NOT NULL DEFAULT 0,notificationsCreated INT UNSIGNED NOT NULL DEFAULT 0,errorCode VARCHAR(80) NULL,startedAt DATETIME NOT NULL,completedAt DATETIME NOT NULL,durationMs INT UNSIGNED NOT NULL DEFAULT 0,INDEX IX_advanced_run_rule(ruleId,startedAt),INDEX IX_advanced_run_department(departmentId,startedAt)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
  advanced_shift_occurrences:
    "CREATE TABLE IF NOT EXISTS advanced_shift_occurrences(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,recordId BIGINT NOT NULL,scheduleFingerprint CHAR(64) NOT NULL,startsAt DATETIME NOT NULL,endsAt DATETIME NOT NULL,taskId INT NOT NULL,status ENUM('active','cancelled') NOT NULL DEFAULT 'active',createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY UQ_advanced_shift_occurrence(recordId,scheduleFingerprint,startsAt),UNIQUE KEY UQ_advanced_shift_task(taskId),INDEX IX_advanced_shift_record(recordId,status,startsAt)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
};

async function upgrade(connection, apply = false, backupDirectory = 'deploy/backups') {
  const [present] = await connection.query(
    'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()',
  );
  const names = new Set(present.map((row) => row.TABLE_NAME));
  for (const required of [
    'users',
    'departments',
    'audit_events',
    'task_operations',
    'notifications',
    'organization_teams',
    'organization_members',
  ])
    if (!names.has(required))
      throw new Error('Work foundation and organization schema are required');
  const plan = Object.entries(tables)
    .filter(([name]) => !names.has(name))
    .map(([, sql]) => sql);
  if (!apply) return { ready: !plan.length, plan, applied: false };
  if (plan.length) {
    fs.mkdirSync(backupDirectory, { recursive: true });
    const backup = { createdAt: new Date().toISOString(), tables: {}, plan };
    for (const name of Object.keys(tables).filter((table) => names.has(table))) {
      const [schema] = await connection.query('SHOW CREATE TABLE ' + name);
      backup.tables[name] = schema[0]['Create Table'];
    }
    fs.writeFileSync(
      path.join(backupDirectory, 'advanced-operations-schema-' + Date.now() + '.json'),
      JSON.stringify(backup, null, 2),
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
    const env = dotenv.parse(fs.readFileSync(file));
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

module.exports = { upgrade, tables };
