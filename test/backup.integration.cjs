// Creates its own database, key and evidence. No hospital records are copied.
const fs = require('node:fs'),
  fsp = fs.promises,
  path = require('node:path'),
  os = require('node:os'),
  assert = require('node:assert/strict'),
  { randomBytes, randomUUID } = require('node:crypto'),
  mysql = require('mysql2/promise'),
  dotenv = require('dotenv');
if (!process.argv.includes('--allow-temporary-schema'))
  throw Error('Disposable schema opt-in required');
const root = path.resolve(__dirname, '..'),
  env = dotenv.parse(
    fs.readFileSync(
      process.argv.find((value) => value.startsWith('--env='))?.slice(6) ||
        '.env',
    ),
  ),
  name = 'careops_backup_test_' + randomBytes(8).toString('hex');
(async () => {
  const db = await mysql.createConnection({
    host: env.DB_HOST,
    port: Number(env.DB_PORT || 3306),
    user: env.DB_USERNAME,
    password: env.DB_PASSWORD,
  });
  let created = false,
    directory;
  try {
    await db.query('CREATE DATABASE `' + name + '` CHARACTER SET utf8mb4');
    created = true;
    await db.changeUser({ database: name });
    await db.query(
      'CREATE TABLE parents(id INT PRIMARY KEY,amount DECIMAL(18,4),payload BLOB,createdAt DATETIME) ENGINE=InnoDB',
    );
    await db.query(
      'CREATE TABLE children(id INT PRIMARY KEY,parentId INT,value INT,twice INT GENERATED ALWAYS AS (value*2) STORED,FOREIGN KEY(parentId) REFERENCES parents(id)) ENGINE=InnoDB',
    );
    await db.query(
      'CREATE TABLE task_evidence(id INT PRIMARY KEY,storageKey VARCHAR(80),byteSize INT) ENGINE=InnoDB',
    );
    await db.query(
      "INSERT INTO parents VALUES(1,123456789.4321,?,'2026-11-05 12:34:56')",
      [Buffer.from([0, 1, 2, 255])],
    );
    await db.query('INSERT INTO children(id,parentId,value) VALUES(1,1,7)');
    directory = await fsp.mkdtemp(
      path.join(os.tmpdir(), 'careops-backup-test-'),
    );
    const encrypted = path.join(directory, 'encrypted'),
      evidence = path.join(directory, 'evidence'),
      keyFile = path.join(directory, 'key.bin');
    await fsp.mkdir(evidence);
    await fsp.writeFile(keyFile, randomBytes(32), { mode: 0o600 });
    const key = randomUUID() + '.pdf',
      fileBytes = Buffer.from('Fixture evidence only, never hospital data.');
    await fsp.writeFile(path.join(evidence, key), fileBytes);
    await db.query('INSERT INTO task_evidence VALUES(1,?,?)', [
      key,
      fileBytes.length,
    ]);
    const cfg = {
      ...env,
      DB_DATABASE: name,
      DB_NAME: name,
      CAREOPS_BACKUP_DIR: encrypted,
      CAREOPS_BACKUP_KEY_FILE: keyFile,
      TASK_EVIDENCE_STORAGE_DIR: evidence,
      BACKUP_AUTOMATION_ENABLED: 'true',
    };
    const archive = require(root + '/scripts/backup-archive.cjs'),
      id = randomUUID(),
      saved = await archive.backup(cfg, id);
    assert.equal(saved.rows, 3);
    assert.equal(saved.files, 1);
    const checked = await archive.verify(cfg, id);
    assert.equal(checked.verified, true);
    assert.equal(checked.sourceRowsChanged, 0);
    assert.equal(checked.rows, 3);
    assert.equal(checked.files, 1);
    const raw = await fsp.readFile(path.join(encrypted, id + '.careops'));
    assert.equal(raw.includes(fileBytes), false);
    assert.equal(raw.includes(Buffer.from('123456789.4321')), false);
    const corrupt = randomUUID(),
      broken = Buffer.from(raw);
    broken[broken.length - 1] ^= 1;
    await fsp.writeFile(path.join(encrypted, corrupt + '.careops'), broken);
    await assert.rejects(archive.verify(cfg, corrupt));
    await assert.rejects(archive.verify(cfg, '../../not-a-backup'));
    assert.equal((await db.query('SELECT * FROM parents'))[0].length, 1);
    const [leftovers] = await db.query(
      "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME LIKE 'careops_restore_%'",
    );
    assert.equal(leftovers.length, 0);
    await require(root + '/scripts/backup-schema.cjs').upgrade(
      db,
      true,
      path.join(directory, 'ddl'),
    );
    assert.equal(
      (await require(root + '/scripts/backup-schema.cjs').upgrade(db, false))
        .ready,
      true,
    );
    const job = randomUUID();
    await db.query("INSERT INTO backup_jobs(id,kind) VALUES(?,'backup')", [
      job,
    ]);
    await Promise.all([
      require(root + '/scripts/backup-worker.cjs').tick(cfg),
      require(root + '/scripts/backup-worker.cjs').tick(cfg),
    ]);
    const [jobs] = await db.query(
      'SELECT state,summary,errorCode FROM backup_jobs WHERE id=?',
      [job],
    );
    assert.equal(jobs[0].state, 'completed', jobs[0].errorCode);
    assert.equal(JSON.parse(jobs[0].summary).verified, true);
    console.log(
      JSON.stringify({
        backupIntegration: true,
        checks: [
          'authenticated encrypted database and evidence',
          'actual isolated restore under restricted account',
          'decimal binary datetime and generated-column roundtrip',
          'foreign-key verification',
          'tampering rejected before restore',
          'source rows preserved',
          'restore schema and account cleanup',
          'durable worker concurrency',
        ],
        realPatientRowsRead: 0,
        sourceRowsChanged: 0,
      }),
    );
  } finally {
    if (created) {
      if (!/^careops_backup_test_[a-f0-9]{16}$/.test(name))
        throw Error('Unsafe test cleanup');
      await db.changeUser({ database: 'information_schema' });
      await db.query('DROP DATABASE `' + name + '`');
    }
    await db.end();
    if (directory) {
      const resolved = path.resolve(directory);
      if (
        !resolved.startsWith(
          path.resolve(os.tmpdir()) + path.sep + 'careops-backup-test-',
        )
      )
        throw Error('Unsafe file cleanup');
      for (const entry of await fsp.readdir(resolved, {
        withFileTypes: true,
      })) {
        const target = path.join(resolved, entry.name);
        if (entry.isDirectory()) {
          for (const child of await fsp.readdir(target))
            await fsp.unlink(path.join(target, child));
          await fsp.rmdir(target);
        } else await fsp.unlink(target);
      }
      await fsp.rmdir(resolved);
    }
  }
})().catch((error) => {
  console.error(
    JSON.stringify({
      backupIntegration: false,
      message: error.message,
      code: error.code || null,
      stack: error.stack?.split('\n').slice(0, 4).join('\n'),
    }),
  );
  process.exitCode = 1;
});
