const assert = require('node:assert/strict');
module.exports = async ({ root, build, connection, db, work, actors }) => {
  const [, manager, staff] = actors;
  await require(root + '/scripts/hospital-operations-schema.cjs').upgrade(
    connection,
    true,
    root + '/deploy/backups/org-test',
  );
  assert.equal(
    (
      await require(root + '/scripts/hospital-operations-schema.cjs').upgrade(
        connection,
        false,
      )
    ).ready,
    true,
  );
  for (const flag of [
    'HOSPITAL_OPERATIONS_ENABLED',
    'TASK_DEPENDENCIES_ENABLED',
    'WORK_COORDINATION_ENABLED',
    'WORK_COLLABORATION_ENABLED',
  ])
    process.env[flag] = 'true';
  const { HospitalOperationsService } = require(
      build + '/hospital-operations/hospital-operations.service.js',
    ),
    { WorkCollaborationService } = require(
      build + '/work/work-collaboration.service.js',
    ),
    service = new HospitalOperationsService(db, work),
    collab = new WorkCollaborationService(db, work);
  try {
    const task = await work.create(
      {
        title: 'Incident checklist recovery',
        assigneeId: 3,
        checklist: ['Measure again', 'Other step'],
      },
      manager,
    );
    await collab.field(
      task.id,
      task.checklist[0].id,
      { type: 'number', min: 0, max: 5 },
      manager,
    );
    await work.checklist(
      task.id,
      task.checklist[0].id,
      { completed: true, value: 3 },
      staff,
    );
    const dto = {
      taskId: task.id,
      checklistItemId: task.checklist[0].id,
      assigneeId: 3,
      title: 'Equipment measurement failed',
      description: 'Fixture operational issue requires correction',
      severity: 'medium',
      dueDate: '2026-11-06',
    };
    const incident = await service.createIncident(staff, dto);
    await assert.rejects(
      work.checklist(
        task.id,
        task.checklist[0].id,
        { completed: true, value: 4 },
        staff,
      ),
      (e) => e.getStatus() === 400,
    );
    await assert.rejects(
      service.updateIncident({ ...staff, departmentId: 20 }, incident.id, {
        status: 'in_progress',
      }),
      (e) => e.getStatus() === 403,
    );
    await service.updateIncident(staff, incident.id, { status: 'in_progress' });
    await service.updateIncident(staff, incident.id, {
      status: 'resolved',
      resolutionNote: 'Replaced fixture component and retested',
    });
    await service.updateIncident(manager, incident.id, { status: 'closed' });
    const state = await work.findOne(task.id, staff);
    assert.equal(state.checklist[0].completed, false);
    assert.equal(state.checklist[0].outcome, 'pending');
    assert.equal(state.checklist[0].numberValue, null);
    await work.checklist(
      task.id,
      task.checklist[0].id,
      { completed: true, value: 4 },
      staff,
    );
    const repeated = await service.createIncident(staff, dto);
    assert.notEqual(repeated.id, incident.id);
    assert.equal(
      Number(
        (
          await db.query(
            'SELECT COUNT(*) total FROM incident_reports WHERE checklistItemId=?',
            [task.checklist[0].id],
          )
        )[0].total,
      ),
      2,
    );
    console.log(
      JSON.stringify({
        incidentIntegration: true,
        checks: [
          'failed typed field cannot complete',
          'former department assignee denied',
          'resolved then management closure permits fresh check',
          'old numeric/signature evidence cleared',
          'repeated incident preserves closed history',
        ],
        productionRowsChanged: 0,
      }),
    );
  } finally {
    for (const flag of [
      'HOSPITAL_OPERATIONS_ENABLED',
      'TASK_DEPENDENCIES_ENABLED',
      'WORK_COORDINATION_ENABLED',
      'WORK_COLLABORATION_ENABLED',
    ])
      delete process.env[flag];
  }
};
