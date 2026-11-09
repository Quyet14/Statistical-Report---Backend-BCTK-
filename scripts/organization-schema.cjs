const fs = require('node:fs'),
  path = require('node:path'),
  mysql = require('mysql2/promise'),
  dotenv = require('dotenv');
const tables = {
  organization_teams:
    'CREATE TABLE IF NOT EXISTS organization_teams(id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,name VARCHAR(150) NOT NULL,departmentId INT NOT NULL,leaderId INT NOT NULL,active BOOLEAN NOT NULL DEFAULT true,createdById INT NOT NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,INDEX IX_team_leader(leaderId,active,departmentId),INDEX IX_team_department(departmentId,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
  organization_members:
    "CREATE TABLE IF NOT EXISTS organization_members(teamId INT NOT NULL,userId INT NOT NULL,position VARCHAR(100) NOT NULL DEFAULT '',PRIMARY KEY(teamId,userId),INDEX IX_member_user(userId,teamId)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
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
  for (const table of [
    'users',
    'departments',
    'branches',
    'audit_events',
    'task_operations',
  ])
    if (!names.has(table))
      throw new Error('Work foundation schema is required');
  const [[role]] = await connection.query(
    "SELECT COLUMN_TYPE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='users' AND COLUMN_NAME='role'",
  );
  if (!role || !/^enum\(/.test(role.COLUMN_TYPE))
    throw new Error('Unexpected role schema; review before applying');
  const values = [...role.COLUMN_TYPE.matchAll(/'([^']+)'/g)].map((m) => m[1]);
  if (
    values.some(
      (value) =>
        !['admin', 'manager', 'staff', 'leader', 'viewer'].includes(value),
    )
  )
    throw new Error('Unexpected existing role');
  const plan = Object.entries(tables)
    .filter(([name]) => !names.has(name))
    .map(([, sql]) => sql);
  if (!values.includes('leader') || !values.includes('viewer'))
    plan.push(
      "ALTER TABLE users MODIFY role ENUM('admin','manager','staff','leader','viewer') NOT NULL DEFAULT 'staff'",
    );
  if (!apply) return { ready: !plan.length, plan, applied: false };
  if (plan.length) {
    const [ddl] = await connection.query('SHOW CREATE TABLE users');
    fs.mkdirSync(backupDirectory, { recursive: true });
    fs.writeFileSync(
      path.join(backupDirectory, 'organization-schema-' + Date.now() + '.json'),
      JSON.stringify(
        {
          createdAt: new Date().toISOString(),
          users: ddl[0]['Create Table'],
          plan,
        },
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
      process.argv.find((v) => v.startsWith('--env='))?.slice(6) || '.env';
    const e = dotenv.parse(fs.readFileSync(file));
    const db = await mysql.createConnection({
      host: e.DB_HOST,
      port: Number(e.DB_PORT || 3306),
      user: e.DB_USERNAME,
      password: e.DB_PASSWORD,
      database: e.DB_DATABASE || e.DB_NAME,
      connectTimeout: 10000,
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
        code: error.code || 'SCHEMA_NOT_READY',
        message: error.code ? 'Database operation failed' : error.message,
      }),
    );
    process.exitCode = 1;
  });
module.exports = { upgrade, tables };
