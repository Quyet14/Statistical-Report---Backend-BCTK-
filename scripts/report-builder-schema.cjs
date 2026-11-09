const fs = require('node:fs'),
  path = require('node:path');
const tables = {
  report_templates:
    'CREATE TABLE report_templates(id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,title VARCHAR(160) NOT NULL,ownerId INT NOT NULL,config JSON NOT NULL,version INT NOT NULL DEFAULT 1,active BOOLEAN NOT NULL DEFAULT true,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  report_delivery_schedules:
    'CREATE TABLE report_delivery_schedules(id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,templateId INT NOT NULL,ownerId INT NOT NULL,recipients JSON NOT NULL,hourVN INT NOT NULL DEFAULT 7,nextRun DATETIME NOT NULL,active BOOLEAN NOT NULL DEFAULT true,version INT NOT NULL DEFAULT 1,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,INDEX IX_report_schedule_due(active,nextRun)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  report_delivery_jobs:
    "CREATE TABLE report_delivery_jobs(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,scheduleId INT NOT NULL,scheduleVersion INT NOT NULL,templateVersion INT NOT NULL,runAt DATETIME NOT NULL,reportDate DATE NOT NULL,state VARCHAR(20) NOT NULL DEFAULT 'queued',attempts INT NOT NULL DEFAULT 0,runAfter DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,leaseUntil DATETIME NULL,leaseToken CHAR(36) NULL,delivered JSON NOT NULL,errorCode VARCHAR(60) NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,finishedAt DATETIME NULL,UNIQUE KEY UQ_report_schedule_run(scheduleId,runAt),INDEX IX_report_job_queue(state,runAfter)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
};
async function upgrade(db, apply = false, backups = 'deploy/backups') {
  const [rows] = await db.query(
    'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()',
  );
  const present = new Set(rows.map((row) => row.TABLE_NAME));
  if (!present.has('tasks') || !present.has('task_operations'))
    throw Error('Work schema required');
  const plan = Object.entries(tables)
    .filter(([name]) => !present.has(name))
    .map(([, sql]) => sql);
  if (!apply) return { ready: !plan.length, plan };
  if (plan.length) {
    fs.mkdirSync(backups, { recursive: true });
    fs.writeFileSync(
      path.join(backups, 'report-builder-schema-' + Date.now() + '.json'),
      JSON.stringify({ createdAt: new Date().toISOString(), plan }),
      { flag: 'wx', mode: 0o600 },
    );
    for (const sql of plan) await db.query(sql);
  }
  return {
    ready: true,
    applied: !!plan.length,
    statements: plan.length,
    recordsDeleted: 0,
  };
}
module.exports = { upgrade, tables };
