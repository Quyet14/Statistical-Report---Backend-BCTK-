const assert = require('node:assert/strict');
module.exports = async ({ root, build, connection, db, work, actors }) => {
  const [admin, manager] = actors;
  const migrate = require(root + '/scripts/report-builder-schema.cjs');
  await migrate.upgrade(connection, true, root + '/deploy/backups/org-test');
  assert.equal((await migrate.upgrade(connection, false)).ready, true);
  assert.equal((await migrate.upgrade(connection, true)).applied, false);
  process.env.REPORT_BUILDER_ENABLED = 'true';
  process.env.REPORT_AUTOMATION_ENABLED = 'true';
  const { ReportBuilderService, nextReportRun } = require(
    build + '/reports/report-builder.service.js',
  );
  const builder = new ReportBuilderService(db);
  const deliveries = [];
  builder.deliver = async (to, subject, bytes, jobId) => {
    assert.equal(bytes.subarray(0, 2).toString(), 'PK');
    deliveries.push({ to, subject, jobId });
  };
  try {
    assert.equal(
      new Date(
        nextReportRun('quarter', 7, new Date('2026-11-05T02:00:00Z')),
      ).toISOString(),
      '2027-01-01T00:00:00.000Z',
    );
    assert.equal(
      new Date(
        nextReportRun('year', 2, new Date('2026-11-05T02:00:00Z')),
      ).toISOString(),
      '2026-12-31T19:00:00.000Z',
    );
    await assert.rejects(builder.list(manager), (e) => e.getStatus() === 403);
    await assert.rejects(
      builder.save(
        null,
        {
          title: 'Unsafe columns',
          config: {
            period: 'month',
            scope: 'company',
            columns: ['passwordHash'],
          },
        },
        admin,
      ),
      (e) => e.getStatus() === 400,
    );
    const record = await builder.save(
      null,
      {
        title: 'Quarterly operational template',
        config: {
          period: 'quarter',
          scope: 'department',
          scopeId: 10,
          columns: ['title', 'dueDate', 'status'],
        },
      },
      admin,
    );
    const task = await work.create(
      {
        title: 'Scheduled operational report fixture',
        assigneeId: 3,
        dueDate: '2026-09-15',
      },
      manager,
    );
    await work.create(
      {
        title: 'Other department report fixture',
        assigneeId: 4,
        dueDate: '2026-09-15',
      },
      admin,
    );
    const preview = await builder.preview(record.id, '2026-08-10', 1, admin);
    assert.ok(preview.rows.some((row) => row.title === task.title));
    assert.ok(
      !preview.rows.some(
        (row) => row.title === 'Other department report fixture',
      ),
    );
    assert.deepEqual(Object.keys(preview.rows[0]), [
      'title',
      'dueDate',
      'status',
    ]);
    const template = (await builder.list(admin)).items.find(
      (row) => row.id === record.id,
    );
    await assert.rejects(
      builder.save(
        record.id,
        { title: template.title, config: template.config, version: 999 },
        admin,
      ),
    );
    await assert.rejects(
      builder.saveSchedule(
        null,
        { templateId: record.id, recipients: [2], hourVN: 7, active: true },
        admin,
      ),
      (e) => e.getStatus() === 400,
    );
    const schedule = await builder.saveSchedule(
      null,
      { templateId: record.id, recipients: [1], hourVN: 7, active: true },
      admin,
    );
    await db.query(
      "UPDATE report_delivery_schedules SET nextRun='2026-10-01 07:00:00' WHERE id=?",
      [schedule.id],
    );
    const now = new Date('2026-10-01T01:00:00Z');
    await Promise.all([builder.tick(now), builder.tick(now)]);
    assert.equal(deliveries.length, 1);
    assert.equal((await builder.schedules(admin)).jobs[0].state, 'completed');
    await builder.tick(now);
    assert.equal(deliveries.length, 1);
    const denied = await builder.saveSchedule(
      null,
      { templateId: record.id, recipients: [1], hourVN: 7, active: true },
      admin,
    );
    await db.query(
      "UPDATE report_delivery_schedules SET nextRun='2026-10-01 07:00:00' WHERE id=?",
      [denied.id],
    );
    await db.query('UPDATE users SET isActive=false WHERE id=1');
    try {
      await builder.tick(now);
      const jobs = (await builder.schedules(admin)).jobs;
      assert.equal(
        jobs.find((job) => job.scheduleId === denied.id).errorCode,
        'OWNER_ACCESS_REVOKED',
      );
      assert.equal(deliveries.length, 1);
    } finally {
      await db.query('UPDATE users SET isActive=true WHERE id=1');
    }
    console.log(
      JSON.stringify({
        reportBuilderIntegration: true,
        checks: [
          'versioned column templates',
          'department filter and minimal projection',
          'quarter/year schedule boundaries',
          'current administrator recipients only',
          'durable queue concurrency',
          'actual xlsx delivery fixture',
          'owner access rechecked before mail',
        ],
        productionRowsChanged: 0,
        realEmailsSent: 0,
      }),
    );
  } finally {
    delete process.env.REPORT_BUILDER_ENABLED;
    delete process.env.REPORT_AUTOMATION_ENABLED;
  }
};
