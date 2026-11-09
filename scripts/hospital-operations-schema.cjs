const fs = require('node:fs');
const path = require('node:path');
const mysql = require('mysql2/promise');
const dotenv = require('dotenv');

const tables = {
  department_requests:
    "CREATE TABLE IF NOT EXISTS department_requests(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,sourceDepartmentId INT NOT NULL,targetDepartmentId INT NOT NULL,requesterId INT NOT NULL,assigneeId INT NOT NULL,title VARCHAR(255) NOT NULL,description TEXT NULL,dueDate DATE NOT NULL,priority ENUM('low','medium','high') NOT NULL DEFAULT 'medium',status ENUM('pending','accepted','in_progress','completed','rejected','cancelled') NOT NULL DEFAULT 'pending',statusNote VARCHAR(1000) NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,closedAt DATETIME NULL,INDEX IX_dept_request_source(sourceDepartmentId,status,createdAt),INDEX IX_dept_request_target(targetDepartmentId,status,createdAt),INDEX IX_dept_request_assignee(assigneeId,status,createdAt),INDEX IX_dept_request_requester(requesterId,createdAt)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
  incident_reports:
    "CREATE TABLE IF NOT EXISTS incident_reports(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,taskId INT NOT NULL,checklistItemId INT NOT NULL,departmentId INT NOT NULL,reporterId INT NOT NULL,assigneeId INT NOT NULL,title VARCHAR(255) NOT NULL,description TEXT NULL,severity ENUM('low','medium','high','critical') NOT NULL,status ENUM('open','in_progress','resolved','closed') NOT NULL DEFAULT 'open',dueDate DATE NOT NULL,resolutionNote VARCHAR(1000) NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,resolvedAt DATETIME NULL,closedAt DATETIME NULL,openSlot TINYINT GENERATED ALWAYS AS (IF(status='closed',NULL,1)) STORED,UNIQUE KEY UQ_incident_open_item(checklistItemId,openSlot),INDEX IX_incident_department(departmentId,status,createdAt),INDEX IX_incident_assignee(assigneeId,status,dueDate)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
  equipment_assets:
    "CREATE TABLE IF NOT EXISTS equipment_assets(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,departmentId INT NOT NULL,assigneeId INT NOT NULL,assetCode VARCHAR(80) NOT NULL,name VARCHAR(255) NOT NULL,location VARCHAR(255) NULL,qrCode CHAR(36) NOT NULL,checklist JSON NOT NULL,inspectionCadence ENUM('daily','weekly','monthly') NOT NULL,nextInspectionDate DATE NOT NULL,maintenanceCadence ENUM('none','daily','weekly','monthly') NOT NULL DEFAULT 'none',nextMaintenanceDate DATE NULL,active BOOLEAN NOT NULL DEFAULT true,createdById INT NOT NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,updatedAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,UNIQUE KEY UQ_equipment_code_department(departmentId,assetCode),UNIQUE KEY UQ_equipment_qr(qrCode),INDEX IX_equipment_schedule(departmentId,active,nextInspectionDate),INDEX IX_equipment_assignee(assigneeId,active)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
  equipment_inspections:
    "CREATE TABLE IF NOT EXISTS equipment_inspections(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,assetId BIGINT NOT NULL,inspectorId INT NOT NULL,dueDate DATE NOT NULL,result ENUM('passed','failed') NOT NULL,checklistResults JSON NOT NULL,notes TEXT NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,INDEX IX_equipment_inspection_asset(assetId,createdAt),INDEX IX_equipment_inspection_inspector(inspectorId,createdAt)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
  equipment_maintenance:
    'CREATE TABLE IF NOT EXISTS equipment_maintenance(id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,assetId BIGINT NOT NULL,performerId INT NOT NULL,dueDate DATE NOT NULL,notes TEXT NOT NULL,createdAt DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,INDEX IX_equipment_maintenance_asset(assetId,createdAt),INDEX IX_equipment_maintenance_performer(performerId,createdAt)) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4',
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
    'task_checklist_items',
    'users',
    'departments',
    'organization_teams',
    'organization_members',
    'audit_events',
  ]) {
    if (!names.has(required))
      throw new Error('Work and organization foundations are required');
  }
  const [columns] = await connection.query(
    "SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='task_checklist_items'",
  );
  const hasOutcome = columns.some((column) => column.COLUMN_NAME === 'outcome');
  const plan = Object.entries(tables)
    .filter(([name]) => !names.has(name))
    .map(([, sql]) => sql);
  if (!hasOutcome) {
    plan.push(
      "ALTER TABLE task_checklist_items ADD COLUMN outcome ENUM('pending','pass','fail','na') NOT NULL DEFAULT 'pending'",
    );
  }
  if (names.has('incident_reports')) {
    const [incidentColumns]=await connection.query("SELECT COLUMN_NAME FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='incident_reports'");
    if(!incidentColumns.some(row=>row.COLUMN_NAME==='openSlot'))plan.push("ALTER TABLE incident_reports ADD COLUMN openSlot TINYINT GENERATED ALWAYS AS (IF(status='closed',NULL,1)) STORED");
    const [incidentIndexes]=await connection.query("SELECT INDEX_NAME FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='incident_reports'");
    if(!incidentIndexes.some(row=>row.INDEX_NAME==='UQ_incident_open_item'))plan.push('ALTER TABLE incident_reports ADD UNIQUE KEY UQ_incident_open_item(checklistItemId,openSlot)');
    if(incidentIndexes.some(row=>row.INDEX_NAME==='UQ_incident_checklist_item'))plan.push('ALTER TABLE incident_reports DROP INDEX UQ_incident_checklist_item');
  }
  if (!apply) return { ready: !plan.length, plan, applied: false };
  if (plan.length) {
    fs.mkdirSync(backupDirectory, { recursive: true });
    const backup = { createdAt: new Date().toISOString(), tables: {}, plan };
    for (const name of [
      'task_checklist_items',
      ...Object.keys(tables).filter((table) => names.has(table)),
    ]) {
      const [schema] = await connection.query('SHOW CREATE TABLE ' + name);
      backup.tables[name] = schema[0]['Create Table'];
    }
    fs.writeFileSync(
      path.join(
        backupDirectory,
        'hospital-operations-schema-' + Date.now() + '.json',
      ),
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
