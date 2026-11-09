const fs = require('node:fs'),
  path = require('node:path');
const tables = {
  review_delegations:
    'CREATE TABLE IF NOT EXISTS review_delegations(id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,ownerId INT NOT NULL,delegateId INT NOT NULL,fromDate DATE NOT NULL,toDate DATE NOT NULL,reason VARCHAR(1000) NOT NULL,active BOOLEAN NOT NULL DEFAULT true,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,INDEX IX_delegation_owner(ownerId,active,fromDate,toDate),INDEX IX_delegation_receiver(delegateId,active,fromDate,toDate)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  task_work_details:
    'CREATE TABLE IF NOT EXISTS task_work_details(taskId INT NOT NULL PRIMARY KEY,estimateMinutes INT NOT NULL DEFAULT 0,returnRequestedBy INT NULL,returnReason VARCHAR(1000) NULL,returnedAt DATETIME NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  task_timers:
    'CREATE TABLE IF NOT EXISTS task_timers(userId INT NOT NULL PRIMARY KEY,taskId INT NOT NULL,actorName VARCHAR(255) NOT NULL,startedAt DATETIME NOT NULL,INDEX IX_timer_task(taskId)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  task_time_entries:
    'CREATE TABLE IF NOT EXISTS task_time_entries(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,taskId INT NOT NULL,userId INT NOT NULL,actorName VARCHAR(255) NOT NULL,startedAt DATETIME NOT NULL,endedAt DATETIME NOT NULL,seconds INT NOT NULL,INDEX IX_time_task(taskId,id),INDEX IX_time_user(userId,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  work_handoffs:
    'CREATE TABLE IF NOT EXISTS work_handoffs(id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,initiatorId INT NOT NULL,receiverId INT NOT NULL,reason VARCHAR(1000) NOT NULL,state VARCHAR(20) NOT NULL,tasks JSON NOT NULL,decisionReason VARCHAR(1000) NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,decidedAt DATETIME NULL,INDEX IX_handoff_receiver(receiverId,state,id),INDEX IX_handoff_initiator(initiatorId,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
};
async function upgrade(db, apply = false, backupDirectory = 'deploy/backups') {
  const [rows] = await db.query(
    'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()',
  );
  const names = new Set(rows.map((row) => row.TABLE_NAME));
  for (const name of [
    'tasks',
    'task_operations',
    'task_dependency_mutex',
    'audit_events',
  ])
    if (!names.has(name)) throw new Error('Dependency/work schema required');
  const plan = Object.entries(tables)
    .filter(([name]) => !names.has(name))
    .map(([, sql]) => sql);
  if (!apply) return { ready: !plan.length, plan, applied: false };
  if (plan.length) {
    fs.mkdirSync(backupDirectory, { recursive: true });
    const ddl = {};
    for (const name of [
      'tasks',
      'task_operations',
      ...Object.keys(tables).filter((name) => names.has(name)),
    ])
      ddl[name] = (await db.query('SHOW CREATE TABLE ' + name))[0][0][
        'Create Table'
      ];
    fs.writeFileSync(
      path.join(backupDirectory, 'coordination-schema-' + Date.now() + '.json'),
      JSON.stringify(
        { createdAt: new Date().toISOString(), ddl, plan },
        null,
        2,
      ),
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
if (require.main === module)
  (async () => {
    const env = require('dotenv').parse(
      fs.readFileSync(
        process.argv.find((v) => v.startsWith('--env='))?.slice(6) || '.env',
      ),
    );
    const db = await require('mysql2/promise').createConnection({
      host: env.DB_HOST,
      port: Number(env.DB_PORT || 3306),
      user: env.DB_USERNAME,
      password: env.DB_PASSWORD,
      database: env.DB_DATABASE || env.DB_NAME,
    });
    try {
      await db.query('SET SESSION lock_wait_timeout=10');
      console.log(
        JSON.stringify(await upgrade(db, process.argv.includes('--apply'))),
      );
    } finally {
      await db.end();
    }
  })().catch((error) => {
    console.error(
      JSON.stringify({
        ready: false,
        code: error.code || 'COORDINATION_SCHEMA_FAILED',
      }),
    );
    process.exitCode = 1;
  });
