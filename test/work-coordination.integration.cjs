const assert = require('node:assert/strict');
module.exports = async function checkCoordination({
  root,
  build,
  connection,
  db,
  work,
  actors,
}) {
  const [admin, manager, staff, other, leader, same, viewer] = actors;
  await require(root + '/scripts/dependency-schema.cjs').upgrade(
    connection,
    true,
    root + '/deploy/backups/org-test',
  );
  const migration = require(root + '/scripts/coordination-schema.cjs');
  await migration.upgrade(connection, true, root + '/deploy/backups/org-test');
  assert.equal((await migration.upgrade(connection, true)).applied, false);
  process.env.TASK_DEPENDENCIES_ENABLED = 'true';
  process.env.WORK_COORDINATION_ENABLED = 'true';
  const { WorkCoordinationService } = require(
    build + '/work/work-coordination.service.js',
  );
  const coord = new WorkCoordinationService(db, work);
  const make = (title, reviewerId) =>
    work.create(
      { title, assigneeId: 3, reviewerId, checklist: ['Step'] },
      manager,
    );
  const a = await make('Measured work A'),
    b = await make('Measured work B');
  await coord.estimate(a.id, 60, manager);
  assert.equal((await coord.details(a.id, staff)).estimateMinutes, 60);
  await assert.rejects(
    coord.estimate(a.id, 60, staff),
    (e) => e.getStatus() === 403,
  );
  await assert.rejects(
    coord.estimate(a.id, 43201, manager),
    (e) => e.getStatus() === 400,
  );
  await assert.rejects(
    coord.start(a.id, manager),
    (e) => e.getStatus() === 403,
  );
  await assert.rejects(coord.start(a.id, other), (e) => e.getStatus() === 404);
  const race = await Promise.allSettled([
    coord.start(a.id, staff),
    coord.start(b.id, staff),
  ]);
  assert.equal(race.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(
    race.filter((r) => r.status === 'rejected' && r.reason.getStatus() === 409)
      .length,
    1,
  );
  const [timer] = await db.query(
    'SELECT taskId FROM task_timers WHERE userId=3',
  );
  await db.query(
    'UPDATE task_timers SET startedAt=DATE_SUB(DATE_ADD(UTC_TIMESTAMP(),INTERVAL 7 HOUR),INTERVAL 90 SECOND) WHERE userId=3',
  );
  await coord.stop(staff);
  await coord.stop(staff);
  const [entry] = await db.query(
    'SELECT seconds FROM task_time_entries WHERE taskId=?',
    [timer.taskId],
  );
  assert.ok(entry.seconds >= 89 && entry.seconds < 100);
  assert.equal(
    (
      await db.query('SELECT id FROM task_time_entries WHERE taskId=?', [
        timer.taskId,
      ])
    ).length,
    1,
  );
  await coord.start(a.id, staff);
  await db.query(
    'UPDATE task_timers SET startedAt=DATE_SUB(DATE_ADD(UTC_TIMESTAMP(),INTERVAL 7 HOUR),INTERVAL 13 HOUR) WHERE userId=3',
  );
  await coord.stop(staff);
  assert.equal(
    (
      await db.query(
        'SELECT seconds FROM task_time_entries WHERE taskId=? ORDER BY id DESC LIMIT 1',
        [a.id],
      )
    )[0].seconds,
    43200,
  );
  await coord.start(a.id, staff);
  await coord.requestReturn(a.id, 'Need clarification', staff);
  assert.equal(
    (await db.query('SELECT userId FROM task_timers WHERE taskId=?', [a.id]))
      .length,
    0,
  );
  await assert.rejects(coord.start(a.id, staff), (e) => e.getStatus() === 409);
  await assert.rejects(
    work.update(a.id, { progress: 20 }, staff),
    (e) => e.getStatus() === 409,
  );
  await assert.rejects(
    work.checklist(a.id, a.checklist[0].id, { completed: true }, staff),
    (e) => e.getStatus() === 409,
  );
  await assert.rejects(
    coord.resolveReturn(a.id, 'Resume approved', same),
    (e) => e.getStatus() === 404,
  );
  await coord.resolveReturn(a.id, 'Manager clarified', manager);
  assert.equal((await coord.details(a.id, staff)).returnRequestedBy, null);
  await coord.start(a.id, staff);
  await work.update(a.id, { status: 'done' }, staff);
  assert.equal(
    (await db.query('SELECT userId FROM task_timers WHERE taskId=?', [a.id]))
      .length,
    0,
  );
  const reviewed = await make('Review closes timer', 2);
  await coord.start(reviewed.id, staff);
  await work.checklist(
    reviewed.id,
    reviewed.checklist[0].id,
    { completed: true },
    staff,
  );
  assert.equal(
    (
      await db.query('SELECT userId FROM task_timers WHERE taskId=?', [
        reviewed.id,
      ])
    ).length,
    0,
  );
  const transfer = await make('Transfer preserves data', 2);
  await work.update(transfer.id, { progress: 25, status: 'doing' }, staff);
  await coord.start(transfer.id, staff);
  await coord.requestReturn(transfer.id, 'Please reassign', staff);
  await assert.rejects(
    coord.transfer(transfer.id, 4, 'Wrong department', manager),
    (e) => e.getStatus() === 403,
  );
  await assert.rejects(
    coord.transfer(transfer.id, 7, 'Read only account', admin),
    (e) => e.getStatus() === 400,
  );
  await assert.rejects(
    coord.transfer(transfer.id, 6, 'Not leader team', leader),
    (e) => e.getStatus() === 403,
  );
  await coord.transfer(transfer.id, 6, 'Reassign within department', manager);
  const moved = await work.findOne(transfer.id, same);
  assert.equal(moved.progress, 25);
  assert.equal(moved.createdById, 2);
  assert.equal(moved.reviewerId, 2);
  assert.equal(moved.checklist.length, 1);
  assert.equal(
    (await coord.details(transfer.id, same)).returnRequestedBy,
    null,
  );
  await assert.rejects(
    work.findOne(transfer.id, staff),
    (e) => e.getStatus() === 404,
  );
  const h1 = await make('Handoff one'),
    h2 = await make('Handoff two');
  const handoff = await coord.createHandoff(
    [h1.id, h2.id],
    6,
    'Shift handoff',
    manager,
  );
  assert.equal((await work.findOne(h1.id, staff)).assigneeId, 3);
  assert.equal((await coord.handoffDetail(handoff.id, same)).items.length, 2);
  await assert.rejects(
    coord.decideHandoff(handoff.id, 'accept', 'Wrong actor', manager),
    (e) => e.getStatus() === 403,
  );
  await assert.rejects(
    coord.handoffDetail(handoff.id, other),
    (e) => e.getStatus() === 404,
  );
  await coord.decideHandoff(
    handoff.id,
    'accept',
    'I accept responsibility',
    same,
  );
  assert.equal((await work.findOne(h1.id, same)).assigneeId, 6);
  assert.equal((await work.findOne(h2.id, same)).assigneeId, 6);
  await assert.rejects(
    coord.decideHandoff(handoff.id, 'accept', 'Duplicate confirmation', same),
    (e) => e.getStatus() === 409,
  );
  const x = await make('Atomic pending one'),
    y = await make('Atomic pending two', 2);
  const pending = await coord.createHandoff(
    [x.id, y.id],
    6,
    'Pending batch',
    manager,
  );
  await work.checklist(y.id, y.checklist[0].id, { completed: true }, staff);
  await assert.rejects(
    coord.decideHandoff(pending.id, 'accept', 'Try locked batch', same),
    (e) => e.getStatus() === 409,
  );
  assert.equal((await work.findOne(x.id, staff)).assigneeId, 3);
  await coord.decideHandoff(
    pending.id,
    'reject',
    'One task needs review',
    same,
  );
  assert.equal((await coord.handoffs(same)).items[0].state, 'rejected');
  const [audit] = await db.query(
    "SELECT beforeData,afterData FROM audit_events WHERE entityId=? AND action='assignment.transfer'",
    [transfer.id],
  );
  assert.ok(audit.beforeData && audit.afterData);
  const { Test } = require('@nestjs/testing'),
    { ValidationPipe } = require('@nestjs/common'),
    { DataSource } = require('typeorm'),
    { getRepositoryToken } = require('@nestjs/typeorm'),
    { UserEntity } = require(build + '/users/entities/user.entity.js'),
    { WorkCoordinationController } = require(
      build + '/work/work-coordination.controller.js',
    );
  const ref = await Test.createTestingModule({
    controllers: [WorkCoordinationController],
    providers: [
      { provide: WorkCoordinationService, useValue: coord },
      { provide: DataSource, useValue: db },
      {
        provide: getRepositoryToken(UserEntity),
        useValue: db.getRepository(UserEntity),
      },
    ],
  }).compile();
  const app = ref.createNestApplication();
  app.setGlobalPrefix('api');
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  await app.init();
  const request = require('supertest'),
    jwt = require('jsonwebtoken');
  const token = (id) =>
    'Bearer ' +
    jwt.sign(
      { sub: id, type: 'access', tokenVersion: 0, role: 'admin' },
      process.env.JWT_SECRET,
      { expiresIn: '5m' },
    );
  try {
    await request(app.getHttpServer())
      .get('/api/work/coordination/tasks/' + b.id)
      .expect(401);
    await request(app.getHttpServer())
      .put('/api/work/coordination/tasks/' + b.id + '/estimate')
      .set('Authorization', token(3))
      .send({ minutes: 1 })
      .expect(403);
    await request(app.getHttpServer())
      .post('/api/work/coordination/timer/stop')
      .set('Authorization', token(7))
      .send({})
      .expect(403);
    await request(app.getHttpServer())
      .put('/api/work/coordination/tasks/' + b.id + '/estimate')
      .set('Authorization', token(2))
      .send({ minutes: 1, unknown: true })
      .expect(400);
    await request(app.getHttpServer())
      .post('/api/work/coordination/handoffs')
      .set('Authorization', token(2))
      .send({ taskIds: [b.id, b.id], receiverId: 6, reason: 'Duplicate tasks' })
      .expect(400);
  } finally {
    await app.close();
    delete process.env.WORK_COORDINATION_ENABLED;
    delete process.env.TASK_DEPENDENCIES_ENABLED;
  }
  console.log(
    JSON.stringify({
      coordinationIntegration: true,
      checks: [
        'single active timer race',
        'actual elapsed and twelve-hour cap',
        'completion and return close timers',
        'return freezes execution',
        'transfer scope and history',
        'receiver-confirmed atomic handoff',
        'locked batch rollback',
        'HTTP guards and DTO',
      ],
      productionRowsChanged: 0,
    }),
  );
};
