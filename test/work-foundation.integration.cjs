// Real MySQL integration in a randomly named disposable schema; never copies user rows.
const fs = require('node:fs'),
  path = require('node:path'),
  assert = require('node:assert/strict'),
  { randomBytes } = require('node:crypto');
if (!process.argv.includes('--allow-temporary-schema'))
  throw new Error('Explicit disposable-schema permission required');
const backend = path.resolve(__dirname, '..');
const resolve = (name) => require.resolve(name, { paths: [backend] });
const mysql = require(resolve('mysql2/promise')),
  dotenv = require(resolve('dotenv')),
  { DataSource } = require(resolve('typeorm'));
const env = dotenv.parse(
  fs.readFileSync(
    process.argv.find((v) => v.startsWith('--env='))?.slice(6) ||
      path.join(backend, '.env'),
  ),
);
const source = env.DB_DATABASE || env.DB_NAME;
if (!/^[a-zA-Z0-9_-]+$/.test(source))
  throw new Error('Unexpected source schema identifier');
const name = 'careops_work_test_' + randomBytes(8).toString('hex');
if (!/^careops_work_test_[a-f0-9]{16}$/.test(name))
  throw new Error('Unsafe test schema');
const options = {
  host: env.DB_HOST,
  port: Number(env.DB_PORT || 3306),
  user: env.DB_USERNAME,
  password: env.DB_PASSWORD,
  connectTimeout: 10000,
};
const { ReportEntity } = require(
  backend +
    '/' +
    (process.env.TEST_BACKEND_RELEASE || 'dist-work-release') +
    '/reports/entities/report.entity.js',
);
const { ReportsService } = require(
  backend +
    '/' +
    (process.env.TEST_BACKEND_RELEASE || 'dist-work-release') +
    '/reports/reports.service.js',
);
const { WorkService } = require(
  backend +
    '/' +
    (process.env.TEST_BACKEND_RELEASE || 'dist-work-release') +
    '/work/work.service.js',
);
const { nextOccurrence } = require(
  backend +
    '/' +
    (process.env.TEST_BACKEND_RELEASE || 'dist-work-release') +
    '/work/work-policy.js',
);
const { NotificationEntity } = require(
  backend +
    '/' +
    (process.env.TEST_BACKEND_RELEASE || 'dist-work-release') +
    '/notifications/entities/notification.entity.js',
);
const { upgrade } = require(backend + '/scripts/work-schema.cjs');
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
      'tasks',
      'task_checklist_items',
      'task_logs',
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
    await upgrade(
      connection,
      true,
      path.join(backend, 'deploy/backups/work-test'),
    );
    await connection.query(
      "INSERT INTO departments(id,name) VALUES(10,'Khoa test A'),(20,'Khoa test B')",
    );
    for (const user of [
      { id: 1, name: 'Admin test', role: 'admin', departmentId: null },
      { id: 2, name: 'Head test A', role: 'manager', departmentId: 10 },
      { id: 3, name: 'Staff test A', role: 'staff', departmentId: 10 },
      { id: 4, name: 'Staff test B', role: 'staff', departmentId: 20 },
    ])
      await connection.query(
        'INSERT INTO users(id,name,email,role,departmentId,isActive,tokenVersion) VALUES(?,?,?,?,?,true,0)',
        [
          user.id,
          user.name,
          'work' + user.id + '@example.invalid',
          user.role,
          user.departmentId,
        ],
      );
    db = new DataSource({
      type: 'mysql',
      host: options.host,
      port: options.port,
      username: options.user,
      password: options.password,
      database: name,
      logging: false,
      synchronize: false,
      entities: [ReportEntity, NotificationEntity],
    });
    await db.initialize();
    process.env.WORK_FOUNDATION_ENABLED = 'true';
    const work = new WorkService(db);
    const admin = {
        id: 1,
        name: 'Admin test',
        role: 'admin',
        departmentId: null,
      },
      head = { id: 2, name: 'Head test A', role: 'manager', departmentId: 10 },
      staff = { id: 3, name: 'Staff test A', role: 'staff', departmentId: 10 };
    const today = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(new Date());
    const task = await work.create(
      {
        title: 'Test review',
        assigneeId: 3,
        reviewerId: 2,
        dueDate: today,
        priority: 'high',
        checklist: ['Step A', 'Step B'],
      },
      head,
    );
    const outside = await work.create(
      {
        title: 'Outside scope',
        assigneeId: 4,
        dueDate: today,
        priority: 'low',
      },
      admin,
    );
    assert.equal(
      (await work.list(head)).some((row) => row.id === outside.id),
      false,
    );
    await assert.rejects(work.findOne(outside.id, head));
    await assert.rejects(
      work.create(
        { title: 'Forbidden cross department', assigneeId: 4, dueDate: today },
        head,
      ),
    );
    await assert.rejects(
      work.update(
        task.id,
        { title: 'Staff changed assignment metadata' },
        staff,
      ),
    );
    await work.update(
      task.id,
      {
        title: task.title,
        assigneeId: 3,
        dueDate: today,
        priority: 'high',
        status: 'doing',
        progress: 10,
      },
      staff,
    );
    let value = await work.checklist(
      task.id,
      task.checklist[0].id,
      { completed: true },
      staff,
    );
    assert.equal(value.progress, 50);
    assert.notEqual(value.approvalState, 'submitted');
    value = await work.checklist(
      task.id,
      task.checklist[1].id,
      { completed: true },
      staff,
    );
    assert.equal(value.progress, 100);
    assert.equal(value.status, 'doing');
    assert.equal(value.approvalState, 'submitted');
    assert.equal(value.locked, true);
    await assert.rejects(work.review(task.id, 'approve', undefined, staff));
    await assert.rejects(work.review(task.id, 'reject', '', head));
    await assert.rejects(
      work.checklist(
        task.id,
        task.checklist[0].id,
        { completed: false },
        staff,
      ),
    );
    value = await work.review(task.id, 'reject', 'Add missing evidence', head);
    assert.equal(value.approvalState, 'rejected');
    assert.equal(value.locked, false);
    value = await work.update(
      task.id,
      { status: 'done', progress: 100 },
      staff,
    );
    assert.equal(value.approvalState, 'submitted');
    value = await work.review(task.id, 'approve', undefined, head);
    assert.equal(value.status, 'done');
    assert.equal(value.approvalState, 'approved');
    await assert.rejects(
      work.update(task.id, { title: 'Edit approved' }, head),
    );
    await work.review(task.id, 'reopen', undefined, head);
    await work.remove(task.id, head);
    assert.equal(
      (await work.list(head)).some((row) => row.id === task.id),
      false,
    );
    assert.equal(
      (await work.page(head, { trash: 'true' })).items.some(
        (row) => row.id === task.id,
      ),
      true,
    );
    await work.restore(task.id, head);
    const before = (await db.query('SELECT COUNT(*) total FROM tasks'))[0]
      .total;
    await assert.rejects(
      work.create(
        { title: 'Rollback invalid item', assigneeId: 3, checklist: [''] },
        head,
      ),
    );
    assert.equal(
      (await db.query('SELECT COUNT(*) total FROM tasks'))[0].total,
      before,
    );
    const template = await work.saveTemplate(
      undefined,
      {
        title: 'Recurring v1',
        assigneeId: 3,
        reviewerId: 2,
        cadence: 'monthly',
        startDate: today,
        checklist: ['Original item'],
        priority: 'medium',
      },
      head,
    );
    const generated = await Promise.all([
      work.generateDue(head),
      work.generateDue(head),
    ]);
    assert.equal(
      generated.reduce((sum, row) => sum + row.generated, 0),
      1,
    );
    const occurrences = await db.query(
      'SELECT * FROM task_occurrences WHERE templateId=?',
      [template.id],
    );
    assert.equal(occurrences.length, 1);
    await work.saveTemplate(
      template.id,
      {
        title: 'Recurring v2',
        assigneeId: 3,
        reviewerId: 2,
        cadence: 'monthly',
        startDate: today,
        checklist: ['New item'],
        priority: 'medium',
      },
      head,
    );
    const old = await work.findOne(occurrences[0].taskId, head);
    assert.equal(old.title, 'Recurring v1');
    assert.equal(old.checklist[0].title, 'Original item');
    assert.equal(
      Number(
        (
          await db.query(
            'SELECT COUNT(*) total FROM task_template_versions WHERE templateId=?',
            [template.id],
          )
        )[0].total,
      ),
      2,
    );
    assert.equal(
      nextOccurrence('2026-01-31', 'monthly', '2026-01-31'),
      '2026-02-28',
    );
    assert.equal(
      nextOccurrence('2026-02-28', 'monthly', '2026-01-31'),
      '2026-03-31',
    );
    const complete = await work.create(
      {
        title: 'On-time report item',
        assigneeId: 3,
        dueDate: today,
        priority: 'medium',
      },
      head,
    );
    await work.update(complete.id, { status: 'done', progress: 100 }, staff);
    await assert.rejects(
      work.create(
        {
          title: 'Wrong department reviewer',
          assigneeId: 4,
          reviewerId: 2,
          dueDate: today,
        },
        admin,
      ),
    );
    const { KpiService } = require(
      backend +
        '/' +
        (process.env.TEST_BACKEND_RELEASE || 'dist-work-release') +
        '/kpi/kpi.service.js',
    );
    const kpi = new KpiService(
      {},
      {
        find: async ({ where }) =>
          db.query(
            'SELECT id,name,departmentId FROM users' +
              (where.departmentId ? ' WHERE departmentId=?' : ''),
            where.departmentId ? [where.departmentId] : [],
          ),
        findOneBy: async ({ id }) =>
          (await db.query('SELECT * FROM users WHERE id=?', [id]))[0],
      },
      { query: db.query.bind(db) },
    );
    const initialKpi = await kpi.getUserKpi(3, 'month', head, today);
    await work.create(
      {
        title: 'Outside selected period',
        assigneeId: 3,
        dueDate: '2020-01-01',
      },
      head,
    );
    assert.equal(
      (await kpi.getUserKpi(3, 'month', head, today)).totalCount,
      initialKpi.totalCount,
    );
    await work.remove(complete.id, head);
    assert.equal(
      (await kpi.getUserKpi(3, 'month', head, today)).completedCount,
      initialKpi.completedCount - 1,
    );
    await work.restore(complete.id, head);
    assert.equal(
      (await kpi.getUserKpi(3, 'month', head, today)).completedCount,
      initialKpi.completedCount,
    );
    assert.ok(
      (await kpi.getRanking('month', head, today)).every(
        (row) => row.departmentId === 10,
      ),
    );
    const reports = new ReportsService(db.getRepository(ReportEntity), db);
    const report = await reports.findAll('day', 'department', 10, today);
    assert.ok(report.data.tasks.every((row) => row.departmentId === 10));
    assert.equal(
      report.data.tasks.some((row) => Number(row.id) === outside.id),
      false,
    );
    assert.ok(report.data.onTimeTasks >= 1);
    assert.equal((await reports.generate('week')).generated, 1);
    await reports.generate('week');
    assert.equal(await db.getRepository(ReportEntity).count(), 1);
    const notifications = db.getRepository(NotificationEntity);
    const { NotificationsService } = require(
      backend +
        '/' +
        (process.env.TEST_BACKEND_RELEASE || 'dist-work-release') +
        '/notifications/notifications.service.js',
    );
    const due = await work.create(
      { title: 'Reminder duplicate regression', assigneeId: 3, dueDate: today },
      head,
    );
    const reminders = new NotificationsService(notifications, {
      createQueryBuilder: () => {
        const q = {
          leftJoin: () => q,
          where: () => q,
          andWhere: () => q,
          getMany: async () => [await work.findOne(due.id, head)],
        };
        return q;
      },
    });
    await reminders.createTaskReminders();
    await reminders.createTaskReminders();
    assert.equal(await notifications.count({ where: { taskId: due.id } }), 1);
    const notice = await notifications.findOneBy({ taskId: due.id });
    await reminders.markAsRead(notice.id, 3);
    await reminders.createTaskReminders();
    assert.ok((await notifications.findOneBy({ id: notice.id })).readAt);
    const logs = await work.activity(head, {});
    assert.ok(logs.items.length > 0);
    assert.ok(logs.items.every((row) => row.departmentId === 10));
    assert.ok(logs.items.some((row) => row.action === 'approve'));
    await assert.rejects(work.activity(staff, {}));
    console.log(
      JSON.stringify({
        passed: true,
        checks: [
          'department isolation',
          'approval and self-approval denial',
          'rejection reason',
          'locked checklist',
          'soft delete and restore',
          'transaction rollback',
          'concurrent recurrence idempotency',
          'template version preservation',
          'monthly anchor',
          'scoped audit',
          'KPI period and trash isolation',
        ],
        productionRowsChanged: 0,
      }),
    );
  } finally {
    if (db?.isInitialized) await db.destroy();
    if (connection && created) {
      await connection.changeUser({ database: 'information_schema' });
      if (!/^careops_work_test_[a-f0-9]{16}$/.test(name))
        throw new Error('Refusing unexpected cleanup');
      await connection.query('DROP DATABASE `' + name + '`');
    }
    if (connection) await connection.end();
  }
})().catch((error) => {
  console.error(
    JSON.stringify({
      passed: false,
      code: error.code,
      message: error.message,
      stack: error.stack?.split('\n').slice(0, 4).join('\n'),
    }),
  );
  process.exitCode = 1;
});
