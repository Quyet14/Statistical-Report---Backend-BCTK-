const fs = require('node:fs'),
  path = require('node:path'),
  mysql = require('mysql2/promise'),
  dotenv = require('dotenv');
const tables = {
  kpi_policies:
    "CREATE TABLE IF NOT EXISTS kpi_policies(id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,title VARCHAR(150) NOT NULL,departmentId INT NOT NULL DEFAULT 0,position VARCHAR(100) NOT NULL DEFAULT '*',periodType VARCHAR(10) NOT NULL,effectiveFrom DATE NOT NULL,config JSON NOT NULL,createdById INT NOT NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,INDEX IX_kpi_policy_scope(periodType,departmentId,effectiveFrom,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
  kpi_assignments:
    "CREATE TABLE IF NOT EXISTS kpi_assignments(userId INT NOT NULL PRIMARY KEY,position VARCHAR(100) NOT NULL DEFAULT '',updatedById INT NOT NULL,updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
  kpi_snapshots:
    'CREATE TABLE IF NOT EXISTS kpi_snapshots(id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,userId INT NOT NULL,departmentId INT NULL,periodType VARCHAR(10) NOT NULL,periodValue DATE NOT NULL,result JSON NOT NULL,createdById INT NOT NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,UNIQUE KEY UQ_kpi_snapshot(userId,periodType,periodValue),INDEX IX_kpi_snapshot_department(departmentId,periodValue,id)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
};
async function upgrade(connection, apply = false, backups = 'deploy/backups') {
  const [rows] = await connection.query(
    'SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()',
  );
  const names = new Set(rows.map((r) => r.TABLE_NAME));
  for (const name of ['users', 'tasks', 'departments', 'audit_events'])
    if (!names.has(name)) throw new Error('Work schema required');
  const plan = Object.entries(tables)
    .filter(([name]) => !names.has(name))
    .map(([, sql]) => sql);
  if (!apply) return { ready: !plan.length, plan, applied: false };
  if (plan.length) {
    fs.mkdirSync(backups, { recursive: true });
    fs.writeFileSync(
      path.join(backups, 'kpi-policies-' + Date.now() + '.json'),
      JSON.stringify({ createdAt: new Date().toISOString(), plan }, null, 2),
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
    const env = dotenv.parse(
      fs.readFileSync(
        process.argv.find((v) => v.startsWith('--env='))?.slice(6) || '.env',
      ),
    );
    const db = await mysql.createConnection({
      host: env.DB_HOST,
      port: Number(env.DB_PORT || 3306),
      user: env.DB_USERNAME,
      password: env.DB_PASSWORD,
      database: env.DB_DATABASE || env.DB_NAME,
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
  })().catch((e) => {
    console.error(
      JSON.stringify({
        ready: false,
        code: e.code || 'SCHEMA_NOT_READY',
        message: e.code ? 'Database operation failed' : e.message,
      }),
    );
    process.exitCode = 1;
  });
module.exports = { upgrade, tables };
