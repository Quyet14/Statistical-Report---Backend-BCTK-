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
const build = root + '/dist-organization-release';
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
      entities: [UserEntity, TaskEntity, KpiScoreEntity],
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
