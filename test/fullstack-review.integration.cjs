// Uses only a disposable schema. It never imports real user rows.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  { randomBytes } = require('node:crypto');
if (!process.argv.includes('--allow-temporary-schema'))
  throw new Error('Disposable schema opt-in required');
const root = path.resolve(__dirname, '..');
const mysql = require('mysql2/promise'),
  dotenv = require('dotenv'),
  { DataSource } = require('typeorm');
const env = dotenv.parse(
  fs.readFileSync(
    process.argv.find((v) => v.startsWith('--env='))?.slice(6) ||
      path.join(root, '.env'),
  ),
);
const source = env.DB_DATABASE || env.DB_NAME;
if (!/^[a-zA-Z0-9_-]+$/.test(source))
  throw new Error('Unexpected source database');
const name = 'careops_org_test_' + randomBytes(8).toString('hex');
const options = {
  host: env.DB_HOST,
  port: Number(env.DB_PORT || 3306),
  user: env.DB_USERNAME,
  password: env.DB_PASSWORD,
  connectTimeout: 10000,
};
const build =
  root +
  '/' +
  (process.env.TEST_BACKEND_RELEASE || 'dist-work-release-20261104-review');
const { NotificationEntity } = require(build + '/notifications/entities/notification.entity.js');
const { UserEntity } = require(build + '/users/entities/user.entity.js');
const { TaskEntity } = require(build + '/tasks/entities/task.entity.js');
const { KpiScoreEntity } = require(build + '/kpi/entities/kpi-score.entity.js');
const { WorkService } = require(build + '/work/work.service.js'),
  { OrganizationService } = require(
    build + '/organization/organization.service.js',
  ),
  { UsersService } = require(build + '/users/users.service.js'),
  { KpiService } = require(build + '/kpi/kpi.service.js');
(async () => {
  let connection,
    db,
    created = false;
  try {
    connection = await mysql.createConnection(options);
    await connection.query(
      'CREATE DATABASE `' + name + '` CHARACTER SET utf8mb4',
    );
    created = true;
    for (const table of [
      'users',
      'departments',
      'branches',
      'tasks',
      'task_checklist_items',
      'task_logs',
      'kpi_scores',
      'reports',
      'notifications',
    ])
      await connection.query(
        'CREATE TABLE `' +
          name +
          '`.`' +
          table +
          '` LIKE `' +
          source +
          '`.`' +
          table +
          '`',
      );
    await connection.changeUser({ database: name });
    const backups = path.join(root, 'deploy/backups/org-test');
    await require(root + '/scripts/work-schema.cjs').upgrade(
      connection,
      true,
      backups,
    );
    await require(root + '/scripts/organization-schema.cjs').upgrade(
      connection,
      true,
      backups,
    );
    assert.equal(
      (
        await require(root + '/scripts/organization-schema.cjs').upgrade(
          connection,
          false,
        )
      ).ready,
      true,
    );
    await connection.query(
      "INSERT INTO branches(id,name) VALUES(1,'Test hospital')",
    );
    await connection.query(
      "INSERT INTO departments(id,name,branchId) VALUES(10,'A',1),(20,'B',1)",
    );
    const actors = [
      { id: 1, name: 'Admin', role: 'admin', departmentId: null },
      { id: 2, name: 'Manager', role: 'manager', departmentId: 10 },
      { id: 3, name: 'Staff A', role: 'staff', departmentId: 10 },
      { id: 4, name: 'Staff B', role: 'staff', departmentId: 20 },
      { id: 5, name: 'Leader A', role: 'leader', departmentId: 10 },
      {
        id: 6,
        name: 'Staff same department other team',
        role: 'staff',
        departmentId: 10,
      },
      { id: 7, name: 'Director', role: 'viewer', departmentId: null },
      {
        id: 8,
        name: 'Leader other department',
        role: 'leader',
        departmentId: 20,
      },
    ];
    for (const actor of actors)
      await connection.query(
        'INSERT INTO users(id,name,email,role,departmentId,isActive,tokenVersion) VALUES(?,?,?,?,?,true,0)',
        [
          actor.id,
          actor.name,
          'org' + actor.id + '@example.invalid',
          actor.role,
          actor.departmentId,
        ],
      );
    db = new DataSource({
      type: 'mysql',
      host: options.host,
      port: options.port,
      username: options.user,
      password: options.password,
      database: name,
      entities: [UserEntity, TaskEntity, KpiScoreEntity, NotificationEntity],
      synchronize: false,
      logging: false,
    });
    await db.initialize();
    process.env.WORK_FOUNDATION_ENABLED = 'true';
    process.env.ORGANIZATION_ENABLED = 'true';
    const [admin, manager, staff, other, leader, same, viewer] = actors;
    const org = new OrganizationService(db),
      work = new WorkService(db),
      users = new UsersService(db.getRepository(UserEntity)),
      kpi = new KpiService(
        db.getRepository(KpiScoreEntity),
        db.getRepository(UserEntity),
        db.getRepository(TaskEntity),
      );
    const dto = {
      name: 'Team A',
      departmentId: 10,
      leaderId: 5,
      active: true,
      members: [{ userId: 3, position: 'Nurse' }],
    };
    const team = await org.save(undefined, dto, manager);
    await assert.rejects(
      org.save(
        undefined,
        { ...dto, departmentId: 20, leaderId: 8, members: [{ userId: 4 }] },
        manager,
      ),
    );
    await assert.rejects(
      org.save(undefined, { ...dto, members: [{ userId: 4 }] }, admin),
    );
    await assert.rejects(
      org.save(
        undefined,
        { ...dto, members: [{ userId: 3 }, { userId: 3 }] },
        manager,
      ),
    );
    await assert.rejects(org.save(team.id, dto, leader));
    await assert.rejects(org.save(team.id, dto, viewer));
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(new Date());
    const task = await work.create(
      { title: 'Own team', assigneeId: 3, reviewerId: 5, dueDate: today },
      leader,
    );
    const hidden = await work.create(
      { title: 'Other team same department', assigneeId: 6, dueDate: today },
      manager,
    );
    const outside = await work.create(
      { title: 'Other department', assigneeId: 4, dueDate: today },
      admin,
    );
    assert.deepEqual(
      (await work.list(leader)).map((t) => t.id),
      [task.id],
    );
    await assert.rejects(work.findOne(hidden.id, leader));
    await assert.rejects(work.findOne(outside.id, leader));
    await assert.rejects(
      work.create({ title: 'Illegal', assigneeId: 6 }, leader),
    );
    await assert.rejects(
      work.create(
        { title: 'Wrong leader reviewer', assigneeId: 6, reviewerId: 5 },
        manager,
      ),
    );
    assert.equal((await work.list(viewer)).length, 3);
    await assert.rejects(work.update(task.id, { progress: 50 }, viewer));
    await assert.rejects(work.remove(task.id, viewer));
    await assert.rejects(work.review(task.id, 'approve', undefined, viewer));
    await assert.rejects(
      work.checklist(task.id, undefined, { title: 'No write' }, viewer),
    );
    await work.update(task.id, { status: 'done', progress: 100 }, staff);
    assert.equal(
      (await work.review(task.id, 'approve', undefined, leader)).status,
      'done',
    );
    assert.deepEqual(
      (await users.findVisible(leader)).map((u) => u.id).sort(),
      [3, 5],
    );
    await assert.rejects(users.findVisibleOne(6, leader));
    assert.ok(
      (await users.findVisible(viewer)).every((u) => u.password === undefined),
    );
    assert.ok(
      (await kpi.getRanking('month', leader, today)).every((row) =>
        [3, 5].includes(row.userId),
      ),
    );
    await assert.rejects(kpi.getUserKpi(6, 'month', leader, today));
    const tree = await org.tree(leader);
    assert.equal(tree.teams.length, 1);
    assert.deepEqual(tree.people.map((u) => u.id).sort(), [3, 5]);
    assert.equal((await org.tree(manager)).departments.length, 1);
    assert.equal((await org.tree(viewer)).departments.length, 2);
    await require(root + '/scripts/kpi-policy-schema.cjs').upgrade(
      connection,
      true,
      backups,
    );
    assert.equal(
      (
        await require(root + '/scripts/kpi-policy-schema.cjs').upgrade(
          connection,
          false,
        )
      ).ready,
      true,
    );
    process.env.KPI_POLICIES_ENABLED = 'true';
    const { KpiPolicyService } = require(build + '/kpi/kpi-policy.service.js');
    const policies = new KpiPolicyService(db);
    const configuredKpi = new KpiService(
      db.getRepository(KpiScoreEntity),
      db.getRepository(UserEntity),
      db.getRepository(TaskEntity),
      policies,
    );
    const config = {
      completionWeight: 50,
      onTimeWeight: 30,
      volumeWeight: 20,
      target: 3,
      low: 1,
      medium: 1.5,
      high: 2,
    };
    const savedPolicy = await policies.save(manager, {
      title: 'Nursing KPI',
      departmentId: 10,
      position: '*',
      periodType: 'month',
      effectiveFrom: today,
      config,
    });
    assert.equal(
      (await configuredKpi.getUserKpi(3, 'month', manager, today)).score,
      90,
    );
    await assert.rejects(
      policies.save(manager, {
        title: 'Wrong department',
        departmentId: 20,
        position: '*',
        periodType: 'month',
        effectiveFrom: today,
        config,
      }),
    );
    await assert.rejects(
      policies.save(viewer, {
        title: 'Illegal',
        departmentId: 10,
        position: '*',
        periodType: 'month',
        effectiveFrom: today,
        config,
      }),
    );
    await assert.rejects(policies.assign(manager, 4, 'Nurse'));
    await policies.assign(manager, 3, 'Nurse');
    const specific = await policies.save(manager, {
      title: 'Position KPI',
      departmentId: 10,
      position: 'Nurse',
      periodType: 'month',
      effectiveFrom: today,
      config: {
        ...config,
        completionWeight: 100,
        onTimeWeight: 0,
        volumeWeight: 0,
      },
    });
    assert.equal(
      (await configuredKpi.getUserKpi(3, 'month', leader, today)).policyId,
      specific.id,
    );
    const previousDate = new Date(today + 'T00:00:00Z');
    previousDate.setUTCDate(1);
    previousDate.setUTCMonth(previousDate.getUTCMonth() - 1);
    const past = previousDate.toISOString().slice(0, 10);
    const historical = await work.create(
      { title: 'Historical KPI task', assigneeId: 3, dueDate: past },
      manager,
    );
    await work.update(historical.id, { status: 'done', progress: 100 }, staff);
    const historicalRows = await configuredKpi.getRanking('month', admin, past);
    const frozen = await policies.freeze(admin, 'month', past, historicalRows);
    assert.equal(frozen.created, 1);
    await work.update(historical.id, { status: 'todo', progress: 0 }, staff);
    const frozenValue = await configuredKpi.getUserKpi(
      3,
      'month',
      manager,
      past,
    );
    assert.equal(frozenValue.score, 100);
    assert.equal(frozenValue.frozen, true);
    assert.equal(frozenValue.completedCount, 1);
    assert.equal(
      (
        await policies.freeze(
          admin,
          'month',
          past,
          await configuredKpi.getRanking('month', admin, past),
        )
      ).created,
      0,
    );
    assert.equal((await policies.history(3)).length, 1);
    await work.remove(historical.id, manager);
    assert.equal(
      (await configuredKpi.getRanking('month', manager, past)).find(
        (row) => row.userId === 3,
      ).completedCount,
      1,
    );

    await assert.rejects(policies.freeze(admin, 'month', today, []));
    await assert.rejects(
      policies.freeze(manager, 'month', past, historicalRows),
    );
    const { Test } = require('@nestjs/testing'),
      { ValidationPipe } = require('@nestjs/common'),
      { getRepositoryToken } = require('@nestjs/typeorm'),
      jwt = require('jsonwebtoken'),
      request = require('supertest');
    const { KpiController } = require(build + '/kpi/kpi.controller.js'),
      { KpiPolicyController } = require(
        build + '/kpi/kpi-policy.controller.js',
      );
    const secret = 'fullstack-test-only-key-at-least-32-bytes';
    process.env.JWT_SECRET = secret;
    const moduleRef = await Test.createTestingModule({
      controllers: [KpiController, KpiPolicyController],
      providers: [
        KpiService,
        KpiPolicyService,
        { provide: DataSource, useValue: db },
        {
          provide: getRepositoryToken(UserEntity),
          useValue: db.getRepository(UserEntity),
        },
        {
          provide: getRepositoryToken(TaskEntity),
          useValue: db.getRepository(TaskEntity),
        },
        {
          provide: getRepositoryToken(KpiScoreEntity),
          useValue: db.getRepository(KpiScoreEntity),
        },
      ],
    }).compile();
    const app = moduleRef.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    const tokenFor = (id) =>
      'Bearer ' +
      jwt.sign(
        { sub: id, role: 'admin', type: 'access', tokenVersion: 0 },
        secret,
        { expiresIn: '5m' },
      );
    try {
      await request(app.getHttpServer())
        .get('/api/kpi/policies')
        .set('Authorization', tokenFor(3))
        .expect(403);
      await request(app.getHttpServer())
        .get('/api/kpi/ranking')
        .set('Authorization', tokenFor(7))
        .expect(200);
      await request(app.getHttpServer())
        .post('/api/kpi/policies')
        .set('Authorization', tokenFor(7))
        .send({})
        .expect(403);
      await request(app.getHttpServer())
        .post('/api/kpi/policies')
        .set('Authorization', tokenFor(2))
        .send({
          title: 'Missing config',
          departmentId: 10,
          position: '*',
          periodType: 'month',
          effectiveFrom: today,
        })
        .expect(400);
      await request(app.getHttpServer())
        .post('/api/kpi/policies')
        .set('Authorization', tokenFor(2))
        .send({
          title: 'Outside',
          departmentId: 20,
          position: '*',
          periodType: 'month',
          effectiveFrom: today,
          config,
        })
        .expect(403);
      await request(app.getHttpServer())
        .get('/api/kpi/history/4')
        .set('Authorization', tokenFor(5))
        .expect(403);
      const historyResponse = await request(app.getHttpServer())
        .get('/api/kpi/history/3')
        .set('Authorization', tokenFor(2))
        .expect(200);
      assert.equal(historyResponse.body.length, 1);
      // concurrencySmoke uses synthetic users only, inside this disposable schema.
      await require('./kpi-concurrency.integration.cjs')({ app, connection, request, tokenFor });
    } finally {
      await app.close();
    }

    process.env.EMPLOYEE_IMPORT_ENABLED = 'true';
    const { EmployeeImportService } = require(
      build + '/users/employee-import.service.js',
    );
    const ExcelJS = require('exceljs');
    const workbook = new ExcelJS.Workbook();
    const worksheet = workbook.addWorksheet('Staff');
    worksheet.addRow(['name', 'email', 'employeeCode', 'department', 'role']);
    worksheet.addRow([
      'Sample imported employee',
      'imported@example.invalid',
      'TEST-IMPORT-001',
      10,
      'staff',
    ]);
    const upload = Buffer.from(await workbook.xlsx.writeBuffer());
    const importer = new EmployeeImportService(db);
    const preview = await importer.preview(upload);
    assert.equal(preview.valid, true);
    assert.equal(preview.totalRows, 1);
    assert.equal(
      (await importer.commit(upload, 'Only-A-Test-Password-54321', admin))
        .importedCount,
      1,
    );
    const [imported] = await db.query(
      'SELECT employeeCode,password,mustChangePassword FROM users WHERE email=?',
      ['imported@example.invalid'],
    );
    assert.equal(imported.employeeCode, 'TEST-IMPORT-001');
    assert.equal(Number(imported.mustChangePassword), 1);
    assert.ok(imported.password.startsWith('$2'));
    await assert.rejects(
      importer.commit(upload, 'Only-A-Test-Password-54321', admin),
    );
    assert.equal(
      Number(
        (
          await db.query('SELECT COUNT(*) total FROM users WHERE email=?', [
            'imported@example.invalid',
          ])
        )[0].total,
      ),
      1,
    );
    await db.query(
      'CREATE TABLE task_evidence LIKE `' + source + '`.`task_evidence`',
    );
    const os = require('node:os'),
      fsp = require('node:fs/promises');
    const testStorage = await fsp.mkdtemp(
      path.join(os.tmpdir(), 'careops-evidence-test-'),
    );
    process.env.TASK_EVIDENCE_ENABLED = 'true';
    process.env.TASK_EVIDENCE_STORAGE_DIR = testStorage;
    try {
      const { TaskEvidenceService } = require(
        build + '/tasks/task-evidence.service.js',
      );
      const evidence = new TaskEvidenceService(db, work);
      const evidenceTask = await work.create(
        {
          title: 'Evidence integration',
          assigneeId: 3,
          reviewerId: 2,
          dueDate: today,
        },
        manager,
      );
      const image = Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jhKsAAAAASUVORK5CYII=',
        'base64',
      );
      const saved = await evidence.add(
        evidenceTask.id,
        { buffer: image, size: image.length, originalname: 'proof.png' },
        staff,
      );
      assert.equal((await evidence.list(evidenceTask.id, staff)).length, 1);
      const download = await evidence.download(
        evidenceTask.id,
        saved.id,
        staff,
      );
      const chunks = [];
      for await (const chunk of download.stream) chunks.push(chunk);
      assert.deepEqual(Buffer.concat(chunks), image);
      await assert.rejects(evidence.download(evidenceTask.id, saved.id, other));
      await work.update(
        evidenceTask.id,
        { status: 'done', progress: 100 },
        staff,
      );
      await assert.rejects(evidence.remove(evidenceTask.id, saved.id, staff));
      await work.review(evidenceTask.id, 'reopen', undefined, manager);
      await evidence.remove(evidenceTask.id, saved.id, staff);
      assert.equal((await evidence.list(evidenceTask.id, staff)).length, 0);
      assert.equal((await fsp.readdir(testStorage)).length, 0);
    } finally {
      const resolved = path.resolve(testStorage),
        temporary = path.resolve(os.tmpdir());
      if (
        !resolved.startsWith(temporary + path.sep) ||
        !path.basename(resolved).startsWith('careops-evidence-test-')
      )
        throw new Error('Refusing unexpected test storage cleanup');
      await fsp.rm(resolved, { recursive: true, force: true });
    }

    await require('./task-dependencies.integration.cjs')({root,build,connection,db,work,actors});

    await require('./work-coordination.integration.cjs')({root,build,connection,db,work,actors});
    await require('./review-delegation.integration.cjs')({root,build,connection,db,work,actors});
    await require('./search-kpi.integration.cjs')({root,build,connection,db,work,actors});
    await require('./work-collaboration.integration.cjs')({root,build,connection,db,work,actors});
    await require('./work-dashboard.integration.cjs')({build,db,work,actors});
    await require('./work-offline.integration.cjs')({build,db,work,actors});
    await require('./report-builder.integration.cjs')({root,build,connection,db,work,actors});
    await require('./incident.integration.cjs')({root,build,connection,db,work,actors});
    await org.save(team.id, { ...dto, active: false }, manager);
    assert.equal((await work.list(leader)).length, 0);
    await assert.rejects(work.findOne(task.id, leader));
    assert.equal((await org.tree(leader)).teams.length, 0);
    await org.save(team.id, dto, manager);
    await db.query('UPDATE users SET departmentId=20 WHERE id=3');
    assert.equal((await work.list(leader)).length, 0);
    assert.equal((await org.tree(leader)).teams[0].members.length, 0);
    console.log(
      JSON.stringify({
        passed: true,
        checks: [
          'team scope excludes same-department outsiders',
          'cross-department assignment denied',
          'leader approval',
          'viewer business writes denied',
          'team membership validation',
          'safe account fields',
          'team KPI scope',
          'disable team revokes scope',
          'department transfer revokes scope',
          'idempotent migration',
          'Excel preview and atomic import',
          'forced initial password change',
          'private evidence roundtrip and scope',
          'approved evidence lock',
          'configurable weighted KPI',
          'position policy precedence',
          'immutable KPI period',
          'HTTP DTO and role enforcement',
        ],
        productionRowsChanged: 0,
      }),
    );
  } finally {
    if (db?.isInitialized) await db.destroy();
    if (connection && created) {
      await connection.changeUser({ database: 'information_schema' });
      if (!/^careops_org_test_[a-f0-9]{16}$/.test(name))
        throw new Error('Refusing cleanup');
      await connection.query('DROP DATABASE `' + name + '`');
    }
    if (connection) await connection.end();
  }
})().catch((error) => {
  console.error(
    JSON.stringify({
      passed: false,
      message: error.message,
      stack: error.stack?.split('\n').slice(0, 5).join('\n'),
    }),
  );
  process.exitCode = 1;
});
