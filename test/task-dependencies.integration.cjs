const assert = require('node:assert/strict');
module.exports = async function checkDependencies({
  root,
  build,
  connection,
  db,
  work,
  actors,
}) {
  const [admin, manager, staff, other, leader, , viewer] = actors;
  const { upgrade } = require(root + '/scripts/dependency-schema.cjs');
  await upgrade(connection, true, root + '/deploy/backups/org-test');
  assert.equal((await upgrade(connection, false)).ready, true);
  assert.equal((await upgrade(connection, true)).applied, false);
  process.env.TASK_DEPENDENCIES_ENABLED = 'true';
  const { TaskDependenciesService } = require(
    build + '/work/task-dependencies.service.js',
  );
  const deps = new TaskDependenciesService(db, work);
  const make = (title, actor = manager, assigneeId = 3, reviewerId) =>
    work.create(
      { title, assigneeId, reviewerId, checklist: ['Step one'] },
      actor,
    );
  const parent = await make('Dependency parent', manager, 3, 2),
    child = await make('Dependency child');
  await deps.save(child.id, [parent.id], manager);
  assert.equal((await deps.get(child.id, staff)).blocked, true);
  await assert.rejects(
    deps.save(child.id, [], staff),
    (e) => e.getStatus() === 403,
  );
  await assert.rejects(
    deps.save(child.id, [], viewer),
    (e) => e.getStatus() === 403,
  );
  await assert.rejects(deps.get(child.id, other), (e) => e.getStatus() === 404);
  await assert.rejects(
    deps.save(child.id, [child.id], manager),
    (e) => e.getStatus() === 409,
  );
  await assert.rejects(
    deps.save(parent.id, [child.id], manager),
    (e) => e.getStatus() === 409,
  );
  for (const payload of [
    { status: 'doing' },
    { status: 'done' },
    { progress: 1 },
  ])
    await assert.rejects(
      work.update(child.id, payload, staff),
      (e) => e.getStatus() === 409,
    );
  await assert.rejects(
    work.checklist(child.id, child.checklist[0].id, { completed: true }, staff),
    (e) => e.getStatus() === 409,
  );
  assert.equal(
    (await work.findOne(child.id, staff)).checklist[0].completed,
    false,
  );
  await work.checklist(
    parent.id,
    parent.checklist[0].id,
    { completed: true },
    staff,
  );
  assert.equal(
    (await deps.get(child.id, staff)).blocked,
    true,
    'submitted is not approved',
  );
  await work.review(parent.id, 'approve', undefined, manager);
  assert.equal((await deps.get(child.id, staff)).blocked, false);
  await work.update(child.id, { status: 'doing', progress: 10 }, staff);
  await assert.rejects(
    deps.save(child.id, [], manager),
    (e) => e.getStatus() === 400,
  );
  await assert.rejects(
    work.review(parent.id, 'reopen', undefined, manager),
    (e) => e.getStatus() === 409,
  );
  await assert.rejects(
    work.remove(parent.id, manager),
    (e) => e.getStatus() === 409,
  );
  await work.update(child.id, { status: 'todo', progress: 0 }, staff);
  await work.review(parent.id, 'reopen', undefined, manager);
  assert.equal((await deps.get(child.id, staff)).blocked, true);
  // Explicit submit/approve paths must enforce dependencies as well.
  const reviewed = await make('Dependency reviewed child', manager, 3, 2);
  await deps.save(reviewed.id, [parent.id], manager);
  await db.query("UPDATE tasks SET progress=100,status='doing' WHERE id=?", [
    reviewed.id,
  ]);
  await db.query(
    'UPDATE task_checklist_items SET completed=true WHERE taskId=?',
    [reviewed.id],
  );
  await assert.rejects(
    work.review(reviewed.id, 'submit', undefined, staff),
    (e) => e.getStatus() === 409,
  );
  await db.query(
    "UPDATE task_operations SET approvalState='submitted' WHERE taskId=?",
    [reviewed.id],
  );
  await assert.rejects(
    work.review(reviewed.id, 'approve', undefined, manager),
    (e) => e.getStatus() === 409,
  );
  await db.query(
    "UPDATE task_operations SET approvalState='draft' WHERE taskId=?",
    [reviewed.id],
  );
  await db.query("UPDATE tasks SET progress=0,status='todo' WHERE id=?", [
    reviewed.id,
  ]);
  await work.remove(parent.id, manager);
  assert.equal((await deps.get(child.id, staff)).blocked, true);
  assert.equal(
    (await deps.get(child.id, staff)).items[0].title,
    null,
    'trash titles are hidden',
  );
  await work.restore(parent.id, manager);
  const x = await make('Dependency X'),
    y = await make('Dependency Y'),
    z = await make('Dependency Z');
  await deps.save(y.id, [x.id], manager);
  await deps.save(z.id, [y.id], manager);
  await assert.rejects(
    deps.save(x.id, [z.id], manager),
    (e) => e.getStatus() === 409,
  );
  assert.deepEqual(
    (await deps.get(x.id, manager)).items,
    [],
    'failed change rolls back',
  );
  const a = await make('Concurrent A'),
    b = await make('Concurrent B');
  const concurrent = await Promise.allSettled([
    deps.save(a.id, [b.id], manager),
    deps.save(b.id, [a.id], manager),
  ]);
  assert.equal(concurrent.filter((r) => r.status === 'fulfilled').length, 1);
  assert.equal(
    concurrent.filter(
      (r) => r.status === 'rejected' && r.reason.getStatus() === 409,
    ).length,
    1,
  );
  // Race a parent reopen against starting its child: exactly one may succeed.
  const raceParent = await make('Concurrent completed parent'),
    raceChild = await make('Concurrent starting child');
  await work.update(raceParent.id, { status: 'done' }, staff);
  await deps.save(raceChild.id, [raceParent.id], manager);
  const stateRace = await Promise.allSettled([
    work.update(raceParent.id, { status: 'todo', progress: 0 }, staff),
    work.update(raceChild.id, { status: 'doing', progress: 1 }, staff),
  ]);
  assert.equal(stateRace.filter((r) => r.status === 'fulfilled').length, 1);
  const outside = await make('Restricted department secret', admin, 4);
  await assert.rejects(
    deps.save(child.id, [outside.id], manager),
    (e) => e.getStatus() === 404,
  );
  await deps.save(child.id, [outside.id], admin);
  assert.equal((await deps.get(child.id, manager)).items[0].title, null);
  assert.equal((await deps.get(child.id, staff)).items[0].title, null);
  assert.equal(
    (await deps.get(child.id, admin)).items[0].title,
    'Restricted department secret',
  );
  await assert.rejects(
    deps.save(child.id, [outside.id], leader),
    (e) => e.getStatus() === 404,
  );
  const [audit] = await db.query(
    "SELECT beforeData,afterData FROM audit_events WHERE action='dependencies.update' AND entityId=? ORDER BY id DESC LIMIT 1",
    [child.id],
  );
  assert.ok(audit.beforeData && audit.afterData);
  const { Test } = require('@nestjs/testing'),
    { ValidationPipe } = require('@nestjs/common'),
    { getRepositoryToken } = require('@nestjs/typeorm');
  const { UserEntity } = require(build + '/users/entities/user.entity.js');
  const { TaskDependenciesController } = require(
    build + '/work/task-dependencies.controller.js',
  );
  const ref = await Test.createTestingModule({
    controllers: [TaskDependenciesController],
    providers: [
      { provide: TaskDependenciesService, useValue: deps },
      { provide: DataSource(), useValue: db },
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
      { sub: id, tokenVersion: 0, type: 'access', role: 'admin' },
      process.env.JWT_SECRET,
      { expiresIn: '5m' },
    );
  try {
    const route = '/api/work/tasks/' + child.id + '/dependencies';
    await request(app.getHttpServer()).get(route).expect(401);
    await request(app.getHttpServer())
      .put(route)
      .set('Authorization', token(3))
      .send({ dependencyIds: [] })
      .expect(403);
    await request(app.getHttpServer())
      .put(route)
      .set('Authorization', token(7))
      .send({ dependencyIds: [] })
      .expect(403);
    for (const body of [
      { dependencyIds: [x.id], extra: true },
      { dependencyIds: ['1'] },
      { dependencyIds: [0] },
      { dependencyIds: [x.id, x.id] },
      { dependencyIds: Array.from({ length: 51 }, (_, i) => i + 1) },
    ])
      await request(app.getHttpServer())
        .put(route)
        .set('Authorization', token(2))
        .send(body)
        .expect(400);
    await request(app.getHttpServer())
      .put(route)
      .set('Authorization', token(2))
      .send({ dependencyIds: [] })
      .expect(200);
    const response = await request(app.getHttpServer())
      .get(route)
      .set('Authorization', token(3))
      .expect(200);
    assert.equal(response.body.canEdit, false);
    process.env.TASK_DEPENDENCIES_ENABLED = 'false';
    await request(app.getHttpServer())
      .get(route)
      .set('Authorization', token(2))
      .expect(503);
  } finally {
    await app.close();
    delete process.env.TASK_DEPENDENCIES_ENABLED;
  }
  console.log(
    JSON.stringify({
      dependencyIntegration: true,
      checks: [
        'idempotent migration',
        'scope and redaction',
        'state/checklist/review gates',
        'undo and trash',
        'transitive cycle rejection',
        'concurrent graph writes',
        'concurrent state transition',
        'audit before/after',
        'HTTP DTO and role guards',
      ],
      productionRowsChanged: 0,
    }),
  );
};
function DataSource() {
  return require('typeorm').DataSource;
}
