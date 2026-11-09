const fs = require('node:fs'),
  path = require('node:path');
const tables = {
  task_participants:
    'CREATE TABLE IF NOT EXISTS task_participants(taskId INT NOT NULL,userId INT NOT NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(taskId,userId),INDEX IX_participant_user(userId,taskId)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  task_approval_steps:
    "CREATE TABLE IF NOT EXISTS task_approval_steps(taskId INT NOT NULL,position INT NOT NULL,reviewerId INT NOT NULL,state VARCHAR(20) NOT NULL DEFAULT 'pending',actedById INT NULL,actedAt DATETIME NULL,reason VARCHAR(1000) NULL,PRIMARY KEY(taskId,position),INDEX IX_step_reviewer(reviewerId,state,taskId)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
  task_comments:
    'CREATE TABLE IF NOT EXISTS task_comments(id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,taskId INT NOT NULL,authorId INT NOT NULL,authorName VARCHAR(255) NOT NULL,body TEXT NOT NULL,mentions JSON NOT NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,deletedAt DATETIME NULL,INDEX IX_comment_task(taskId,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  notification_preferences:
    'CREATE TABLE IF NOT EXISTS notification_preferences(userId INT NOT NULL PRIMARY KEY,upcoming BOOLEAN NOT NULL DEFAULT true,overdue BOOLEAN NOT NULL DEFAULT true,mentions BOOLEAN NOT NULL DEFAULT true,handoffs BOOLEAN NOT NULL DEFAULT true,approvals BOOLEAN NOT NULL DEFAULT true) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
};
const columns = {
  fieldType: "VARCHAR(20) NOT NULL DEFAULT 'tick'",
  lowerBound: 'DOUBLE NULL',
  upperBound: 'DOUBLE NULL',
  numberValue: 'DOUBLE NULL',
  signedById: 'INT NULL',
  signedAt: 'DATETIME NULL',
};
async function upgrade(db, apply = false, backups = 'deploy/backups') {
  const [rows] = await db.query(
    'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()',
  );
  const names = new Set(rows.map((row) => row.TABLE_NAME));
  for (const name of [
    'tasks',
    'task_checklist_items',
    'task_operations',
    'task_dependency_mutex',
    'notifications',
    'audit_events',
  ])
    if (!names.has(name))
      throw Error('Work, dependency and notification schema required');
  const plan = Object.entries(tables)
    .filter(([name]) => !names.has(name))
    .map(([, sql]) => sql);
  const [fields] = await db.query(
    "SELECT COLUMN_NAME,DATA_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='task_checklist_items'",
  );
  const present = new Set(fields.map((row) => row.COLUMN_NAME));
  for (const [name, type] of Object.entries(columns))
    if (!present.has(name))
      plan.push(
        'ALTER TABLE task_checklist_items ADD COLUMN ' + name + ' ' + type,
      );
  const [notices] = await db.query(
    "SELECT COLUMN_NAME,DATA_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='notifications'",
  );
  const noticeNames = new Set(notices.map((row) => row.COLUMN_NAME));
  if (
    notices.find((row) => row.COLUMN_NAME === 'type')?.DATA_TYPE !== 'varchar'
  )
    plan.push(
      'ALTER TABLE notifications MODIFY COLUMN type VARCHAR(30) NOT NULL',
    );
  if (!noticeNames.has('eventKey'))
    plan.push(
      "ALTER TABLE notifications ADD COLUMN eventKey VARCHAR(100) NOT NULL DEFAULT 'reminder'",
    );
  if (!noticeNames.has('href'))
    plan.push('ALTER TABLE notifications ADD COLUMN href VARCHAR(255) NULL');
  const [indexes] = await db.query(
    "SELECT INDEX_NAME,GROUP_CONCAT(COLUMN_NAME ORDER BY SEQ_IN_INDEX) columnsList FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='notifications' AND NON_UNIQUE=0 AND INDEX_NAME<>'PRIMARY' GROUP BY INDEX_NAME",
  );
  if (
    !indexes.some(
      (row) => row.columnsList === 'taskId,userId,notificationDate,eventKey',
    )
  )
    plan.push(
      'ALTER TABLE notifications ADD UNIQUE INDEX UQ_notice_event(taskId,userId,notificationDate,eventKey)',
    );
  for (const row of indexes)
    if (row.columnsList === 'taskId,userId,notificationDate') {
      if (!/^[A-Za-z0-9_]+$/.test(row.INDEX_NAME))
        throw Error('Unexpected index name');
      plan.push(
        'ALTER TABLE notifications DROP INDEX `' + row.INDEX_NAME + '`',
      );
    }
  if (!apply) return { ready: !plan.length, plan, applied: false };
  if (plan.length) {
    fs.mkdirSync(backups, { recursive: true });
    const ddl = {};
    for (const name of [
      'tasks',
      'task_checklist_items',
      'notifications',
      ...Object.keys(tables).filter((name) => names.has(name)),
    ])
      ddl[name] = (await db.query('SHOW CREATE TABLE ' + name))[0][0][
        'Create Table'
      ];
    fs.writeFileSync(
      path.join(backups, 'collaboration-schema-' + Date.now() + '.json'),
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
        code: error.code || 'COLLABORATION_SCHEMA_FAILED',
      }),
    );
    process.exitCode = 1;
  });
