import { ReportsService } from './reports.service';
describe('Report scope and timeliness', () => {
  const original = process.env.WORK_FOUNDATION_ENABLED;
  afterEach(() => {
    if (original === undefined) delete process.env.WORK_FOUNDATION_ENABLED;
    else process.env.WORK_FOUNDATION_ENABLED = original;
    jest.useRealTimers();
  });
  it('requires an explicit scope ID for a department, branch or account', async () => {
    const query = jest.fn();
    const reports = new ReportsService({} as any, { query } as any);
    for (const scope of ['department', 'branch', 'user'])
      await expect(
        reports.findAll('week', scope, undefined, '2026-10-30'),
      ).rejects.toThrow();
    await expect(
      reports.findAll('week', 'company', 10, '2026-10-30'),
    ).rejects.toThrow();
    expect(query).not.toHaveBeenCalled();
  });
  it('filters the SQL scope and distinguishes completed late from unknown dates', async () => {
    process.env.WORK_FOUNDATION_ENABLED = 'true';
    jest.useFakeTimers();
    jest.setSystemTime(new Date('2026-10-30T07:00:00Z'));
    const dueDate = '2026-10-30';
    const query = jest
      .fn()
      .mockResolvedValueOnce([
        {
          id: 1,
          status: 'done',
          priority: 'medium',
          dueDate,
          completedAt: '2026-10-30 10:00:00',
          completedDay: '2026-10-30',
          departmentId: 10,
        },
        {
          id: 2,
          status: 'done',
          priority: 'medium',
          dueDate,
          completedAt: '2026-10-31 10:00:00',
          completedDay: '2026-10-31',
          departmentId: 10,
        },
        {
          id: 3,
          status: 'done',
          priority: 'medium',
          dueDate,
          completedAt: null,
          departmentId: 10,
        },
      ])
      .mockResolvedValueOnce([]);
    const reports = new ReportsService({} as any, { query } as any);
    const report = await reports.findAll('day', 'department', 10, dueDate);
    expect(query.mock.calls[0][0]).toContain('u.departmentId=?');
    expect(query.mock.calls[0][0]).toContain('m.deletedAt IS NULL');
    expect(query.mock.calls[0][1]).toEqual([dueDate, dueDate, 10]);
    expect(report.data).toMatchObject({
      completedTasks: 3,
      onTimeTasks: 1,
      lateTasks: 1,
      completionDateUnknown: 1,
    });
  });
});
