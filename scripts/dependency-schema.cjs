const fs = require('node:fs'),
  path = require('node:path');
const tables = {
  task_dependency_mutex:
    'CREATE TABLE IF NOT EXISTS task_dependency_mutex(id INT NOT NULL PRIMARY KEY) ENGINE=InnoDB',
  task_dependencies:
    'CREATE TABLE IF NOT EXISTS task_dependencies(taskId INT NOT NULL,dependencyId INT NOT NULL,createdById INT NOT NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,PRIMARY KEY(taskId,dependencyId),INDEX IX_dependency_parent(dependencyId,taskId)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
};
async function upgrade(db, apply = false, backupDirectory = 'deploy/backups') {
  const [rows] = await db.query(
    'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()',
  );
  const names = new Set(rows.map((row) => row.TABLE_NAME));
  for (const table of ['tasks', 'task_operations', 'audit_events'])
    if (!names.has(table)) throw new Error('Work foundation schema required');
  const plan = Object.entries(tables)
    .filter(([name]) => !names.has(name))
    .map(([, sql]) => sql);
  const hasMutex =
    names.has('task_dependency_mutex') &&
    (await db.query('SELECT id FROM task_dependency_mutex WHERE id=1'))[0]
      .length;
  if (!hasMutex)
    plan.push('INSERT IGNORE INTO task_dependency_mutex(id) VALUES(1)');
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
      path.join(backupDirectory, 'dependencies-schema-' + Date.now() + '.json'),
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
        code: error.code || 'DEPENDENCIES_SCHEMA_FAILED',
      }),
    );
    process.exitCode = 1;
  });
