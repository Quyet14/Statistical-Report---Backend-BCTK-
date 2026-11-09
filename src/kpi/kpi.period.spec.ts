import { KpiService } from './kpi.service';
describe('KPI period and soft-delete filtering', () => {
  const original = process.env.WORK_FOUNDATION_ENABLED;
  afterEach(() => {
    if (original === undefined) delete process.env.WORK_FOUNDATION_ENABLED;
    else process.env.WORK_FOUNDATION_ENABLED = original;
  });
  it('uses the selected week and excludes trash with the same department scope', async () => {
    process.env.WORK_FOUNDATION_ENABLED = 'true';
    const query = jest.fn().mockResolvedValue([
      {
        id: 1,
        assigneeId: 3,
        status: 'done',
        dueDate: '2026-10-30',
        completedDay: '2026-10-31',
      },
    ]);
    const service = new KpiService(
      {} as any,
      {
        find: jest
          .fn()
          .mockResolvedValue([{ id: 3, name: 'Staff A', departmentId: 10 }]),
      } as any,
      { query } as any,
    );
    const rows = await service.getRanking(
      'week',
      { id: 2, role: 'manager', departmentId: 10 } as any,
      '2026-11-01',
    );
    expect(query.mock.calls[0][0]).toContain('m.deletedAt IS NULL');
    expect(query.mock.calls[0][1]).toEqual([3, '2026-10-26', '2026-11-01']);
    expect(rows[0]).toMatchObject({
      userId: 3,
      departmentId: 10,
      totalCount: 1,
      completedCount: 1,
      lateCount: 1,
      onTimeCount: 0,
    });
  });
  it('rejects malformed dates before requesting ranking data', async () => {
    const find = jest.fn();
    const service = new KpiService({} as any, { find } as any, {} as any);
    await expect(
      service.getRanking(
        'month',
        { id: 1, role: 'admin' } as any,
        '2026-13-01',
      ),
    ).rejects.toThrow();
    expect(find).not.toHaveBeenCalled();
  });
});
