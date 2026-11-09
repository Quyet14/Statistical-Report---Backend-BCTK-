// Logical, authenticated backup. No shell command, SQL dump import, or public files.
const fs = require('node:fs'),
  fsp = fs.promises,
  path = require('node:path'),
  { Readable } = require('node:stream'),
  { pipeline } = require('node:stream/promises'),
  { createGzip, createGunzip } = require('node:zlib'),
  { createInterface } = require('node:readline'),
  {
    randomBytes,
    randomUUID,
    createHash,
    createCipheriv,
    createDecipheriv,
  } = require('node:crypto'),
  mysql = require('mysql2/promise');
const MAGIC = Buffer.from('COPSBK01'),
  MAX_FILE = 2 * 1024 * 1024 * 1024,
  MAX_LINE = 16 * 1024 * 1024;
const quote = (name) => {
  if (!/^[A-Za-z0-9_]+$/.test(name)) throw Error('UNSUPPORTED_IDENTIFIER');
  return '`' + name + '`';
};
const idSafe = (id) =>
  typeof id === 'string' &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(id);
const storageSafe = (name) =>
  typeof name === 'string' &&
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}\.(?:jpg|jpeg|png|pdf)$/.test(
    name,
  );
const encode = (value) =>
  Buffer.isBuffer(value) ? { binary: value.toString('base64') } : value;
const decode = (value) =>
  value && typeof value === 'object' && typeof value.binary === 'string'
    ? Buffer.from(value.binary, 'base64')
    : value;
function settings(env) {
  const root = path.resolve(env.CAREOPS_BACKUP_DIR || ''),
    keyFile = env.CAREOPS_BACKUP_KEY_FILE;
  if (
    !env.CAREOPS_BACKUP_DIR ||
    !path.isAbsolute(env.CAREOPS_BACKUP_DIR) ||
    !keyFile ||
    !path.isAbsolute(keyFile) ||
    path.resolve(keyFile).startsWith(root + path.sep)
  )
    throw Error('BACKUP_CONFIGURATION_INVALID');
  return {
    root,
    keyFile,
    db: {
      host: env.DB_HOST,
      port: Number(env.DB_PORT || 3306),
      user: env.DB_USERNAME,
      password: env.DB_PASSWORD,
      database: env.DB_DATABASE || env.DB_NAME,
      dateStrings: true,
      supportBigNumbers: true,
      bigNumberStrings: true,
    },
  };
}
async function keyFor(env) {
  const options = settings(env),
    stat = await fsp.lstat(options.keyFile);
  if (!stat.isFile() || stat.isSymbolicLink())
    throw Error('BACKUP_KEY_INVALID');
  const key = await fsp.readFile(options.keyFile);
  if (key.length !== 32) throw Error('BACKUP_KEY_INVALID');
  await fsp.mkdir(options.root, { recursive: true, mode: 0o700 });
  const rootStat = await fsp.lstat(options.root);
  if (rootStat.isSymbolicLink() || !rootStat.isDirectory())
    throw Error('BACKUP_DIRECTORY_INVALID');
  return { ...options, key };
}
async function* dump(db, env) {
  const [objects] = await db.query(
    "SELECT (SELECT COUNT(*) FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE())+(SELECT COUNT(*) FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=DATABASE())+(SELECT COUNT(*) FROM information_schema.EVENTS WHERE EVENT_SCHEMA=DATABASE())+(SELECT COUNT(*) FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_TYPE<>'BASE TABLE') total",
  );
  if (Number(objects[0].total)) throw Error('UNSUPPORTED_DATABASE_OBJECTS');
  const [tables] = await db.query(
    'SELECT TABLE_NAME name,ENGINE engine FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() ORDER BY TABLE_NAME',
  );
  if (tables.some((table) => table.engine !== 'InnoDB'))
    throw Error('NON_TRANSACTIONAL_TABLE');
  yield JSON.stringify({
    type: 'header',
    version: 1,
    createdAt: new Date().toISOString(),
    tables: tables.length,
  }) + '\n';
  let totalRows = 0,
    files = 0,
    bytes = 0;
  for (const table of tables) {
    quote(table.name);
    const [definition] = await db.query(
        'SHOW CREATE TABLE ' + quote(table.name),
      ),
      [fields] = await db.query('SHOW FULL COLUMNS FROM ' + quote(table.name)),
      [indexes] = await db.query(
        'SHOW INDEX FROM ' + quote(table.name) + " WHERE Key_name='PRIMARY'",
      );
    const primary = indexes
      .sort((a, b) => a.Seq_in_index - b.Seq_in_index)
      .map((field) => field.Column_name);
    if (!primary.length) throw Error('TABLE_WITHOUT_PRIMARY_KEY');
    const columns = fields.map((field) => field.Field),
      insertColumns = fields
        .filter((field) => !/(?:VIRTUAL|STORED) GENERATED/i.test(field.Extra))
        .map((field) => field.Field);
    for (const name of columns) quote(name);
    yield JSON.stringify({
      type: 'table',
      name: table.name,
      ddl: definition[0]['Create Table'],
      columns,
      insertColumns,
      primary,
    }) + '\n';
    let offset = 0;
    const hash = createHash('sha256');
    for (;;) {
      const [rows] = await db.query(
        {
          sql:
            'SELECT * FROM ' +
            quote(table.name) +
            ' ORDER BY ' +
            primary.map(quote).join(',') +
            ' LIMIT 500 OFFSET ?',
          rowsAsArray: true,
        },
        [offset],
      );
      if (!rows.length) break;
      for (const row of rows) {
        const values = row.map(encode),
          encoded = JSON.stringify(values);
        if (Buffer.byteLength(encoded) > MAX_LINE)
          throw Error('BACKUP_ROW_TOO_LARGE');
        hash.update(encoded + '\n');
        yield JSON.stringify({ type: 'row', table: table.name, values }) + '\n';
        totalRows++;
        if (totalRows > 2000000) throw Error('BACKUP_ROW_LIMIT');
      }
      offset += rows.length;
    }
    yield JSON.stringify({
      type: 'table-end',
      name: table.name,
      count: offset,
      sha256: hash.digest('hex'),
    }) + '\n';
  }
  if (tables.some((table) => table.name === 'task_evidence')) {
    const [evidence] = await db.query(
      'SELECT storageKey,byteSize FROM task_evidence ORDER BY id',
    );
    const seen = new Set();
    for (const item of evidence) {
      if (seen.has(item.storageKey)) continue;
      seen.add(item.storageKey);
      if (
        !storageSafe(item.storageKey) ||
        !path.isAbsolute(env.TASK_EVIDENCE_STORAGE_DIR || '')
      )
        throw Error('EVIDENCE_CONFIGURATION_INVALID');
      const file = path.join(env.TASK_EVIDENCE_STORAGE_DIR, item.storageKey),
        stat = await fsp.lstat(file);
      if (
        !stat.isFile() ||
        stat.isSymbolicLink() ||
        stat.size > 5 * 1024 * 1024 ||
        stat.size !== Number(item.byteSize)
      )
        throw Error('EVIDENCE_FILE_INVALID');
      const data = await fsp.readFile(file);
      if (data.length !== stat.size) throw Error('EVIDENCE_CHANGED');
      yield JSON.stringify({
        type: 'evidence',
        name: item.storageKey,
        bytes: data.length,
        sha256: createHash('sha256').update(data).digest('hex'),
        data: data.toString('base64'),
      }) + '\n';
      files++;
      bytes += data.length;
    }
  }
  yield JSON.stringify({
    type: 'end',
    tables: tables.length,
    rows: totalRows,
    files,
    evidenceBytes: bytes,
  }) + '\n';
}
async function backup(env, id = randomUUID()) {
  if (!idSafe(id)) throw Error('BACKUP_ID_INVALID');
  const options = await keyFor(env),
    file = path.join(options.root, id + '.careops'),
    partial = file + '.partial',
    db = await mysql.createConnection(options.db);
  let summary;
  try {
    await db.query("SET time_zone='+00:00'");
    await db.query('SET TRANSACTION ISOLATION LEVEL REPEATABLE READ');
    await db.query('START TRANSACTION WITH CONSISTENT SNAPSHOT, READ ONLY');
    const iv = randomBytes(12),
      prefix = Buffer.concat([MAGIC, iv]),
      cipher = createCipheriv('aes-256-gcm', options.key, iv);
    cipher.setAAD(prefix);
    const handle = await fsp.open(partial, 'wx', 0o600);
    await handle.write(Buffer.concat([prefix, Buffer.alloc(16)]), 0, 36, 0);
    await handle.close();
    let outputBytes = 36;
    const { Transform } = require('node:stream');
    const limiter = new Transform({
      transform(chunk, encoding, callback) {
        outputBytes += chunk.length;
        if (outputBytes > MAX_FILE) callback(Error('BACKUP_SIZE_LIMIT'));
        else callback(null, chunk);
      },
    });
    const records = async function* () {
      for await (const line of dump(db, env)) {
        const entry = JSON.parse(line);
        if (entry.type === 'end')
          summary = {
            tables: entry.tables,
            rows: entry.rows,
            files: entry.files,
            evidenceBytes: entry.evidenceBytes,
          };
        yield line;
      }
    };
    await pipeline(
      Readable.from(records()),
      createGzip(),
      cipher,
      limiter,
      fs.createWriteStream(partial, { flags: 'r+', start: 36 }),
    );
    const tagHandle = await fsp.open(partial, 'r+');
    try {
      await tagHandle.write(cipher.getAuthTag(), 0, 16, 20);
      await tagHandle.sync();
    } finally {
      await tagHandle.close();
    }
    await db.commit();
    await fsp.rename(partial, file);
    return {
      ...summary,
      archiveBytes: outputBytes,
      encrypted: true,
      version: 1,
    };
  } catch (error) {
    await db.rollback().catch(() => {});
    await fsp.unlink(partial).catch(() => {});
    throw error;
  } finally {
    await db.end();
  }
}
async function* records(file, key) {
  const stat = await fsp.lstat(file);
  if (
    !stat.isFile() ||
    stat.isSymbolicLink() ||
    stat.size < 37 ||
    stat.size > MAX_FILE
  )
    throw Error('BACKUP_FILE_INVALID');
  const handle = await fsp.open(file, 'r'),
    header = Buffer.alloc(36);
  try {
    await handle.read(header, 0, 36, 0);
  } finally {
    await handle.close();
  }
  if (!header.subarray(0, 8).equals(MAGIC))
    throw Error('BACKUP_FORMAT_INVALID');
  const decipher = createDecipheriv('aes-256-gcm', key, header.subarray(8, 20));
  decipher.setAAD(header.subarray(0, 20));
  decipher.setAuthTag(header.subarray(20));
  const clear = new (require('node:stream').PassThrough)();
  const transfer = pipeline(
    fs.createReadStream(file, { start: 36 }),
    decipher,
    createGunzip(),
    clear,
  );
  transfer.catch(() => {});
  const lines = createInterface({ input: clear, crlfDelay: Infinity });
  let ended = false;
  try {
    for await (const line of lines) {
      if (line.length > MAX_LINE) throw Error('BACKUP_ROW_TOO_LARGE');
      if (ended) throw Error('BACKUP_FORMAT_INVALID');
      const entry = JSON.parse(line);
      if (entry.type === 'end') ended = true;
      yield entry;
    }
    await transfer;
    if (!ended) throw Error('BACKUP_INCOMPLETE');
  } finally {
    lines.close();
    clear.destroy();
    await transfer.catch(() => {});
  }
}
async function validate(file, key) {
  let current = null,
    summary,
    header = false,
    tableCount = 0,
    totalRows = 0,
    files = 0,
    bytes = 0;
  const names = new Set();
  for await (const entry of records(file, key)) {
    if (entry.type === 'header') {
      if (header || entry.version !== 1) throw Error('BACKUP_FORMAT_INVALID');
      header = true;
    } else if (!header) throw Error('BACKUP_FORMAT_INVALID');
    else if (entry.type === 'table') {
      if (
        current ||
        names.has(entry.name) ||
        typeof entry.ddl !== 'string' ||
        !entry.ddl.startsWith('CREATE TABLE ' + quote(entry.name) + ' (') ||
        !Array.isArray(entry.columns) ||
        !Array.isArray(entry.insertColumns) ||
        !Array.isArray(entry.primary)
      )
        throw Error('BACKUP_FORMAT_INVALID');
      for (const name of [
        ...entry.columns,
        ...entry.insertColumns,
        ...entry.primary,
      ])
        quote(name);
      names.add(entry.name);
      current = {
        name: entry.name,
        columns: entry.columns.length,
        count: 0,
        hash: createHash('sha256'),
      };
      tableCount++;
    } else if (entry.type === 'row') {
      if (
        !current ||
        current.name !== entry.table ||
        !Array.isArray(entry.values) ||
        entry.values.length !== current.columns
      )
        throw Error('BACKUP_FORMAT_INVALID');
      current.hash.update(JSON.stringify(entry.values) + '\n');
      current.count++;
      totalRows++;
    } else if (entry.type === 'table-end') {
      if (
        !current ||
        current.name !== entry.name ||
        current.count !== entry.count ||
        current.hash.digest('hex') !== entry.sha256
      )
        throw Error('BACKUP_CHECKSUM_INVALID');
      current = null;
    } else if (entry.type === 'evidence') {
      if (current || !storageSafe(entry.name) || typeof entry.data !== 'string')
        throw Error('BACKUP_FORMAT_INVALID');
      const data = Buffer.from(entry.data, 'base64');
      if (
        data.length !== entry.bytes ||
        data.length > 5 * 1024 * 1024 ||
        createHash('sha256').update(data).digest('hex') !== entry.sha256
      )
        throw Error('EVIDENCE_CHECKSUM_INVALID');
      files++;
      bytes += data.length;
    } else if (entry.type === 'end') {
      if (
        current ||
        entry.tables !== tableCount ||
        entry.rows !== totalRows ||
        entry.files !== files ||
        entry.evidenceBytes !== bytes
      )
        throw Error('BACKUP_CHECKSUM_INVALID');
      summary = {
        tables: tableCount,
        rows: totalRows,
        files,
        evidenceBytes: bytes,
      };
    } else throw Error('BACKUP_FORMAT_INVALID');
  }
  if (!summary) throw Error('BACKUP_INCOMPLETE');
  return summary;
}
async function verify(env, id) {
  if (!idSafe(id)) throw Error('BACKUP_ID_INVALID');
  const options = await keyFor(env),
    file = path.join(options.root, id + '.careops');
  const summary = await validate(file, options.key); // Authenticate the entire archive BEFORE any restore DDL.
  const suffix = randomBytes(8).toString('hex'),
    database = 'careops_restore_' + suffix,
    user = 'cops_restore_' + suffix,
    password = randomBytes(32).toString('hex'),
    directory = path.join(options.root, 'restore-' + suffix);
  const admin = await mysql.createConnection(options.db);
  let target,
    created = false,
    account = false;
  const restored = [];
  try {
    await admin.query(
      'CREATE DATABASE ' + quote(database) + ' CHARACTER SET utf8mb4',
    );
    created = true;
    await admin.query("CREATE USER ?@'%' IDENTIFIED BY ?", [user, password]);
    account = true;
    await admin.query(
      'GRANT SELECT,INSERT,CREATE,ALTER,INDEX,REFERENCES,DROP ON ' +
        quote(database) +
        ".* TO ?@'%'",
      [user],
    );
    target = await mysql.createConnection({
      ...options.db,
      database,
      user,
      password,
    });
    await target.query("SET time_zone='+00:00'");
    await target.query('SET FOREIGN_KEY_CHECKS=0');
    await fsp.mkdir(directory, { mode: 0o700 });
    let table;
    for await (const entry of records(file, options.key)) {
      if (entry.type === 'table') {
        await target.query(entry.ddl);
        table = entry;
      } else if (entry.type === 'row') {
        if (table?.name !== entry.table) throw Error('BACKUP_FORMAT_INVALID');
        await target.query(
          'INSERT INTO ' +
            quote(table.name) +
            ' (' +
            table.insertColumns.map(quote).join(',') +
            ') VALUES(' +
            table.insertColumns.map(() => '?').join(',') +
            ')',
          table.insertColumns.map((name) =>
            decode(entry.values[table.columns.indexOf(name)]),
          ),
        );
      } else if (entry.type === 'table-end') {
        const hash = createHash('sha256');
        let count = 0;
        for (;;) {
          const [rows] = await target.query(
            {
              sql:
                'SELECT * FROM ' +
                quote(table.name) +
                ' ORDER BY ' +
                table.primary.map(quote).join(',') +
                ' LIMIT 500 OFFSET ?',
              rowsAsArray: true,
            },
            [count],
          );
          if (!rows.length) break;
          for (const row of rows)
            hash.update(JSON.stringify(row.map(encode)) + '\n');
          count += rows.length;
        }
        if (count !== entry.count || hash.digest('hex') !== entry.sha256)
          throw Error('RESTORE_CHECKSUM_FAILED');
        const [check] = await target.query('CHECK TABLE ' + quote(entry.name));
        if (
          check.some(
            (result) =>
              result.Msg_type === 'error' ||
              (result.Msg_type === 'status' && result.Msg_text !== 'OK'),
          )
        )
          throw Error('RESTORE_TABLE_CHECK_FAILED');
      } else if (entry.type === 'evidence') {
        if (!storageSafe(entry.name)) throw Error('EVIDENCE_FILE_INVALID');
        const destination = path.resolve(directory, entry.name);
        if (path.dirname(destination) !== path.resolve(directory))
          throw Error('RESTORE_PATH_INVALID');
        await fsp.writeFile(destination, Buffer.from(entry.data, 'base64'), {
          flag: 'wx',
          mode: 0o600,
        });
        restored.push(destination);
        if (
          createHash('sha256')
            .update(await fsp.readFile(destination))
            .digest('hex') !== entry.sha256
        )
          throw Error('RESTORE_EVIDENCE_FAILED');
      }
    }
    await target.query('SET FOREIGN_KEY_CHECKS=1');
    const [constraints] = await target.query(
      'SELECT CONSTRAINT_NAME name,TABLE_NAME child,REFERENCED_TABLE_NAME parent,GROUP_CONCAT(COLUMN_NAME ORDER BY ORDINAL_POSITION) childColumns,GROUP_CONCAT(REFERENCED_COLUMN_NAME ORDER BY ORDINAL_POSITION) parentColumns FROM information_schema.KEY_COLUMN_USAGE WHERE CONSTRAINT_SCHEMA=DATABASE() AND REFERENCED_TABLE_NAME IS NOT NULL GROUP BY CONSTRAINT_NAME,TABLE_NAME,REFERENCED_TABLE_NAME',
    );
    for (const constraint of constraints) {
      const children = constraint.childColumns.split(','),
        parents = constraint.parentColumns.split(',');
      const [bad] = await target.query(
        'SELECT COUNT(*) total FROM ' +
          quote(constraint.child) +
          ' c LEFT JOIN ' +
          quote(constraint.parent) +
          ' p ON ' +
          children
            .map(
              (name, index) =>
                'c.' + quote(name) + '=p.' + quote(parents[index]),
            )
            .join(' AND ') +
          ' WHERE ' +
          children
            .map((name) => 'c.' + quote(name) + ' IS NOT NULL')
            .join(' AND ') +
          ' AND p.' +
          quote(parents[0]) +
          ' IS NULL',
      );
      if (Number(bad[0].total)) throw Error('RESTORE_FOREIGN_KEY_FAILED');
    }
    return {
      ...summary,
      verified: true,
      checkedAt: new Date().toISOString(),
      databaseRestored: true,
      evidenceRestored: true,
      sourceRowsChanged: 0,
    };
  } finally {
    if (target) await target.end().catch(() => {});
    for (const restoredFile of restored) {
      if (path.dirname(path.resolve(restoredFile)) !== path.resolve(directory))
        throw Error('RESTORE_CLEANUP_PATH_INVALID');
      await fsp.unlink(restoredFile).catch(() => {});
    }
    await fsp.rmdir(directory).catch(() => {});
    try {
      if (created) {
        if (
          !/^careops_restore_[a-f0-9]{16}$/.test(database) ||
          database === options.db.database
        )
          throw Error('RESTORE_CLEANUP_DATABASE_INVALID');
        await admin.query('DROP DATABASE ' + quote(database));
      }
      if (account) {
        if (!/^cops_restore_[a-f0-9]{16}$/.test(user))
          throw Error('RESTORE_CLEANUP_USER_INVALID');
        await admin.query("DROP USER ?@'%'", [user]);
      }
    } finally {
      await admin.end();
    }
  }
}
module.exports = { backup, verify, validate, keyFor, idSafe, settings };
