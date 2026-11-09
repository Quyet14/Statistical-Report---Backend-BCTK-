const fs = require('node:fs'),
  fsp = fs.promises,
  path = require('node:path'),
  { randomUUID } = require('node:crypto'),
  mysql = require('mysql2/promise'),
  archive = require('./backup-archive.cjs');
const parse = (value) =>
  typeof value === 'string' ? JSON.parse(value) : value;
async function tick(env) {
  if (env.BACKUP_AUTOMATION_ENABLED !== 'true') return;
  const config = archive.settings(env),
    db = await mysql.createConnection(config.db);
  let lease, id, heartbeat;
  try {
    await db.beginTransaction();
    try {
      const [policies] = await db.query(
        'SELECT * FROM backup_policy WHERE id=1 FOR UPDATE',
      );
      const policy = policies[0];
      const [now] = await db.query('SELECT UTC_TIMESTAMP() now');
      if (policy?.enabled && String(policy.nextRun) <= String(now[0].now)) {
        const [running] = await db.query(
          "SELECT id FROM backup_jobs WHERE kind='backup' AND state IN ('queued','running') LIMIT 1",
        );
        if (!running.length)
          await db.query(
            "INSERT INTO backup_jobs(id,kind) VALUES(?,'backup')",
            [randomUUID()],
          );
        const day = new Intl.DateTimeFormat('en-CA', {
          timeZone: 'Asia/Ho_Chi_Minh',
        }).format(new Date());
        const next = new Date(
          day + 'T' + String(policy.hourVN).padStart(2, '0') + ':00:00+07:00',
        );
        if (next.getTime() <= Date.now())
          next.setTime(next.getTime() + 86400000);
        await db.query('UPDATE backup_policy SET nextRun=? WHERE id=1', [
          next.toISOString().slice(0, 19).replace('T', ' '),
        ]);
      }
      await db.commit();
    } catch (error) {
      await db.rollback();
      throw error;
    }
    // Never repeat a running backup after a crashed worker: mark it for review.
    await db.query(
      "UPDATE backup_jobs SET state='failed',errorCode='WORKER_INTERRUPTED',finishedAt=UTC_TIMESTAMP(),leaseToken=NULL,leaseUntil=NULL WHERE state='running' AND leaseUntil<UTC_TIMESTAMP()",
    );
    const [jobs] = await db.query(
      "SELECT * FROM backup_jobs WHERE state='queued' ORDER BY createdAt,id LIMIT 1",
    );
    const job = jobs[0];
    if (!job) return;
    id = job.id;
    lease = randomUUID();
    const [claim] = await db.query(
      "UPDATE backup_jobs SET state='running',leaseToken=?,leaseUntil=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 MINUTE) WHERE id=? AND state='queued'",
      [lease, id],
    );
    if (!claim.affectedRows) return;
    heartbeat = setInterval(() => {
      void db
        .query(
          "UPDATE backup_jobs SET leaseUntil=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 MINUTE) WHERE id=? AND leaseToken=? AND state='running'",
          [id, lease],
        )
        .catch(() => {});
    }, 60000);
    heartbeat.unref();
    try {
      let summary;
      if (job.kind === 'backup') {
        const saved = await archive.backup(env, id);
        await db.query(
          'UPDATE backup_jobs SET summary=? WHERE id=? AND leaseToken=?',
          [JSON.stringify(saved), id, lease],
        );
        const checked = await archive.verify(env, id);
        summary = { ...saved, ...checked };
      } else if (job.kind === 'verify' && archive.idSafe(job.parentId)) {
        const [parents] = await db.query(
          "SELECT id,state FROM backup_jobs WHERE id=? AND kind='backup' AND state IN ('completed','failed')",
          [job.parentId],
        );
        if (!parents.length) throw Error('BACKUP_NOT_AVAILABLE');
        summary = await archive.verify(env, job.parentId);
      } else throw Error('BACKUP_JOB_INVALID');
      await db.query(
        "UPDATE backup_jobs SET state='completed',summary=?,errorCode=NULL,finishedAt=UTC_TIMESTAMP(),leaseUntil=NULL,leaseToken=NULL WHERE id=? AND leaseToken=?",
        [JSON.stringify(summary), id, lease],
      );
    } catch (error) {
      const allowed = [
        'UNSUPPORTED_DATABASE_OBJECTS',
        'NON_TRANSACTIONAL_TABLE',
        'TABLE_WITHOUT_PRIMARY_KEY',
        'EVIDENCE_FILE_INVALID',
        'EVIDENCE_CHANGED',
        'EVIDENCE_CONFIGURATION_INVALID',
        'BACKUP_SIZE_LIMIT',
        'BACKUP_ROW_LIMIT',
        'BACKUP_CONFIGURATION_INVALID',
        'BACKUP_KEY_INVALID',
        'BACKUP_NOT_AVAILABLE',
        'RESTORE_CHECKSUM_FAILED',
        'RESTORE_TABLE_CHECK_FAILED',
        'RESTORE_FOREIGN_KEY_FAILED',
        'RESTORE_EVIDENCE_FAILED',
      ];
      const code = allowed.includes(error.message)
        ? error.message
        : 'BACKUP_OR_RESTORE_FAILED';
      await db.query(
        "UPDATE backup_jobs SET state='failed',errorCode=?,finishedAt=UTC_TIMESTAMP(),leaseUntil=NULL,leaseToken=NULL WHERE id=? AND leaseToken=?",
        [code, id, lease],
      );
    }
    // Retain at least three verified copies; never remove the only usable backup.
    const [policies] = await db.query(
      'SELECT retentionDays FROM backup_policy WHERE id=1',
    );
    if (policies.length) {
      const days = Number(policies[0].retentionDays);
      if (Number.isInteger(days) && days >= 7 && days <= 365) {
        const [copies] = await db.query(
          "SELECT id,finishedAt FROM backup_jobs WHERE kind='backup' AND state='completed' ORDER BY finishedAt DESC",
        );
        for (const copy of copies.slice(3)) {
          const finished = Date.parse(String(copy.finishedAt) + 'Z');
          if (
            !archive.idSafe(copy.id) ||
            !Number.isFinite(finished) ||
            finished >= Date.now() - days * 86400000
          )
            continue;
          const file = path.resolve(config.root, copy.id + '.careops');
          if (path.dirname(file) !== config.root)
            throw Error('BACKUP_RETENTION_PATH_INVALID');
          await fsp.unlink(file).catch((error) => {
            if (error.code !== 'ENOENT') throw error;
          });
          await db.query(
            "UPDATE backup_jobs SET state='pruned' WHERE id=? AND state='completed'",
            [copy.id],
          );
        }
      }
    }
  } finally {
    if (heartbeat) clearInterval(heartbeat);
    await db.end();
  }
}
module.exports = { tick };
if (require.main === module) {
  const envPath = process.argv
    .find((value) => value.startsWith('--env='))
    ?.slice(6);
  const env = envPath
    ? require('dotenv').parse(fs.readFileSync(envPath))
    : process.env;
  let running = false;
  const run = async () => {
    if (running) return;
    running = true;
    try {
      await tick(env);
    } catch {
      console.error(
        'CareOps backup worker failed. Check configuration and job status; no database contents logged.',
      );
    } finally {
      running = false;
    }
  };
  void run();
  if (!process.argv.includes('--once')) setInterval(run, 60000);
}
