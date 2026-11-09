const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');
const tables = {
  task_operations:
    "CREATE TABLE IF NOT EXISTS task_operations(taskId INT NOT NULL PRIMARY KEY,reviewerId INT NULL,approvalState VARCHAR(20) NOT NULL DEFAULT 'draft',rejectionReason TEXT NULL,submittedAt DATETIME NULL,reviewedAt DATETIME NULL,completedAt DATETIME NULL,deletedAt DATETIME NULL,INDEX IX_work_review(reviewerId,approvalState,deletedAt,taskId)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
  audit_events:
    'CREATE TABLE IF NOT EXISTS audit_events(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,actorId INT NULL,actorName VARCHAR(255) NOT NULL,departmentId INT NULL,entityType VARCHAR(40) NOT NULL,entityId INT NOT NULL,action VARCHAR(64) NOT NULL,summary VARCHAR(255) NOT NULL,beforeData JSON NULL,afterData JSON NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,INDEX IX_audit_department(departmentId,id),INDEX IX_audit_entity(entityType,entityId,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  task_templates:
    "CREATE TABLE IF NOT EXISTS task_templates(id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,title VARCHAR(255) NOT NULL,assigneeId INT NOT NULL,createdById INT NOT NULL,departmentId INT NULL,reviewerId INT NULL,priority VARCHAR(10) NOT NULL DEFAULT 'medium',cadence VARCHAR(10) NOT NULL,anchorDate DATE NOT NULL,nextRun DATE NOT NULL,active BOOLEAN NOT NULL DEFAULT true,version INT NOT NULL DEFAULT 1,checklist JSON NOT NULL,lastError VARCHAR(255) NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,INDEX IX_template_due(active,nextRun,id),INDEX IX_template_department(departmentId,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
  task_template_versions:
    'CREATE TABLE IF NOT EXISTS task_template_versions(id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,templateId INT NOT NULL,version INT NOT NULL,snapshot JSON NOT NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY UQ_template_version(templateId,version)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  task_occurrences:
    'CREATE TABLE IF NOT EXISTS task_occurrences(id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,templateId INT NOT NULL,occurrenceDate DATE NOT NULL,taskId INT NOT NULL,templateVersion INT NOT NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY UQ_occurrence(templateId,occurrenceDate),UNIQUE KEY UQ_occurrence_task(taskId)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
};
async function upgrade(
  connection,
  apply = false,
  backupDirectory = 'deploy/backups',
) {
  const [present] = await connection.query(
    'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()',
  );
  const names = new Set(present.map((row) => row.TABLE_NAME));
  for (const required of [
    'tasks',
    'users',
    'departments',
    'task_checklist_items',
  ])
    if (!names.has(required))
      throw new Error('Missing expected application tables');
  const plan = Object.entries(tables)
    .filter(([name]) => !names.has(name))
    .map(([, sql]) => sql);
  if (!apply) return { ready: !plan.length, plan, applied: false };
  if (plan.length) {
    fs.mkdirSync(backupDirectory, { recursive: true });
    const backup = { createdAt: new Date().toISOString(), tables: {}, plan };
    for (const name of [
      'tasks',
      'users',
      'departments',
      'task_checklist_items',
      ...Object.keys(tables).filter((name) => names.has(name)),
    ]) {
      const [schema] = await connection.query('SHOW CREATE TABLE ' + name + '');
      backup.tables[name] = schema[0]['Create Table'];
    }
    fs.writeFileSync(
      path.join(backupDirectory, 'work-schema-' + Date.now() + '.json'),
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
      process.argv.find((v) => v.startsWith('--env='))?.slice(6) || '.env';
    const e = { ...dotenv.parse(fs.readFileSync(file)), ...process.env };
    const connection = await mysql.createConnection({
      host: e.DB_HOST,
      port: Number(e.DB_PORT || 3306),
      user: e.DB_USERNAME,
      password: e.DB_PASSWORD,
      database: e.DB_DATABASE || e.DB_NAME,
      connectTimeout: 10000,
    });
    try {
      await connection.query('SET SESSION lock_wait_timeout=10');
      console.log(
        JSON.stringify(
          await upgrade(connection, process.argv.includes('--apply')),
        ),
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
module.exports = { upgrade, tables };
