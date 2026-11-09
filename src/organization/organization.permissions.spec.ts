import { RolesGuard } from '../common/guards/roles.guard';
import { workScope } from '../work/work-policy';
describe('Organizational permissions', () => {
  const original = process.env.ORGANIZATION_ENABLED;
  afterEach(() => {
    if (original === undefined) delete process.env.ORGANIZATION_ENABLED;
    else process.env.ORGANIZATION_ENABLED = original;
  });
  it('fails closed for a leader without a department and scopes a configured leader to active teams', () => {
    process.env.ORGANIZATION_ENABLED = 'true';
    expect(workScope({ id: 5, role: 'leader' }).sql).toBe('1=0');
    const scope = workScope({ id: 5, role: 'leader', departmentId: 10 });
    expect(scope.values).toEqual([10, 5, 5]);
    expect(scope.sql).toContain('og.active=true');
    expect(scope.sql).toContain('og.departmentId=u.departmentId');
  });
  it('denies all business writes to viewers even without a role decorator', () => {
    const guard = new RolesGuard({ getAllAndOverride: () => undefined } as any);
    const context = (method: string, path = '/api/tasks/9') =>
      ({
        getHandler: () => null,
        getClass: () => null,
        switchToHttp: () => ({
          getRequest: () => ({ method, path, user: { role: 'viewer' } }),
        }),
      }) as any;
    for (const method of ['POST', 'PUT', 'PATCH', 'DELETE'])
      expect(guard.canActivate(context(method))).toBe(false);
    expect(guard.canActivate(context('GET'))).toBe(true);
    expect(
      guard.canActivate(context('PATCH', '/api/notifications/3/read')),
    ).toBe(true);
  });
  it('does not implicitly give leaders personnel or configuration administration', () => {
    const guard = new RolesGuard({
      getAllAndOverride: () => ['admin', 'manager'],
    } as any);
    const context = {
      getHandler: () => null,
      getClass: () => null,
      switchToHttp: () => ({
        getRequest: () => ({ method: 'PATCH', user: { role: 'leader' } }),
      }),
    } as any;
    expect(guard.canActivate(context)).toBe(false);
  });
});
