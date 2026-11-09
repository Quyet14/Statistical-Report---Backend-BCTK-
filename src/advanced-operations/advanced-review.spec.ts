import { AdvancedOperationsService } from './advanced-operations.service';
describe('Published program scope', () => {
  const flags = [
    'ADVANCED_OPERATIONS_ENABLED',
    'ORGANIZATION_ENABLED',
    'WORK_FOUNDATION_ENABLED',
  ];
  const previous = Object.fromEntries(
    flags.map((key) => [key, process.env[key]]),
  );
  beforeEach(() => {
    for (const key of flags) process.env[key] = 'true';
  });
  afterEach(() => {
    for (const key of flags)
      if (previous[key] === undefined) delete process.env[key];
      else process.env[key] = previous[key];
  });
  it('lets an unassigned read-only director see published programs across departments', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const service = new AdvancedOperationsService({ query } as any);
    await expect(
      service.list({ id: 7, role: 'viewer', departmentId: null } as any),
    ).resolves.toEqual([]);
    expect(query.mock.calls[0][0]).toContain(
      "r.status IN ('published','completed','closed')",
    );
    expect(query.mock.calls[0][1]).toEqual([7, 7]);
  });
  it('does not expose other employees private drafts to a team leader', async () => {
    const query = jest.fn().mockResolvedValue([]);
    const service = new AdvancedOperationsService({ query } as any);
    await service.list({ id: 5, role: 'leader', departmentId: 10 } as any);
    expect(query.mock.calls[0][0]).toContain('r.ownerId=?');
    expect(query.mock.calls[0][1]).toEqual([5, 5, 10, 5]);
  });
});
