const fs = require('node:fs'),
  path = require('node:path');
const tables = {
  backup_policy:
    'CREATE TABLE backup_policy(id INT NOT NULL PRIMARY KEY,enabled BOOLEAN NOT NULL DEFAULT false,hourVN INT NOT NULL DEFAULT 2,retentionDays INT NOT NULL DEFAULT 30,nextRun DATETIME NOT NULL,updatedBy INT NULL,updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  backup_jobs:
    "CREATE TABLE backup_jobs(id CHAR(36) NOT NULL PRIMARY KEY,kind VARCHAR(20) NOT NULL,parentId CHAR(36) NULL,actorId INT NULL,state VARCHAR(20) NOT NULL DEFAULT 'queued',leaseToken CHAR(36) NULL,leaseUntil DATETIME NULL,summary JSON NULL,errorCode VARCHAR(60) NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,finishedAt DATETIME NULL,INDEX IX_backup_queue(state,createdAt),INDEX IX_backup_parent(parentId,kind)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
};
async function upgrade(db, apply = false, backups = 'deploy/backups') {
  const [rows] = await db.query(
    'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()',
  );
  const present = new Set(rows.map((row) => row.TABLE_NAME));
  const plan = Object.entries(tables)
    .filter(([name]) => !present.has(name))
    .map(([, sql]) => sql);
  if (!apply) return { ready: !plan.length, plan };
  if (plan.length) {
    fs.mkdirSync(backups, { recursive: true });
    fs.writeFileSync(
      path.join(backups, 'backup-schema-' + Date.now() + '.json'),
      JSON.stringify({ createdAt: new Date().toISOString(), plan }),
      { flag: 'wx', mode: 0o600 },
    );
    for (const sql of plan) await db.query(sql);
  }
  await db.query(
    'INSERT IGNORE INTO backup_policy(id,nextRun) VALUES(1,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 1 DAY))',
  );
  return {
    ready: true,
    applied: !!plan.length,
    statements: plan.length,
    recordsDeleted: 0,
  };
}
module.exports = { upgrade, tables };
