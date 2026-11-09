import {
  nextOccurrence,
  reviewAction,
  validDay,
  vietnamDay,
  vietnamTimestamp,
  workScope,
} from './work-policy';
describe('Work policy', () => {
  it('uses database department scope and fails closed for an unassigned manager', () => {
    expect(workScope({ id: 2, role: 'manager', departmentId: 10 })).toEqual({
      sql: 'u.departmentId=?',
      values: [10],
    });
    expect(workScope({ id: 2, role: 'manager' }).sql).toBe('1=0');
    expect(workScope({ id: 3, role: 'staff' })).toEqual({
      sql: 't.assigneeId=?',
      values: [3],
    });
  });
  it('never permits self-approval or a different reviewer', () => {
    expect(() =>
      reviewAction(
        { assigneeId: 3, reviewerId: 3, approvalState: 'submitted' },
        { id: 3, role: 'admin' },
        'approve',
      ),
    ).toThrow();
    expect(() =>
      reviewAction(
        { assigneeId: 3, reviewerId: 2, approvalState: 'submitted' },
        { id: 4, role: 'manager' },
        'approve',
      ),
    ).toThrow();
  });
  it('requires a rejection reason and a submitted task', () => {
    expect(() =>
      reviewAction(
        { assigneeId: 3, reviewerId: 2, approvalState: 'submitted' },
        { id: 2, role: 'manager' },
        'reject',
        '',
      ),
    ).toThrow();
    expect(() =>
      reviewAction(
        { assigneeId: 3, reviewerId: 2, approvalState: 'draft' },
        { id: 2, role: 'manager' },
        'approve',
      ),
    ).toThrow();
    expect(() =>
      reviewAction(
        { assigneeId: 3, reviewerId: 2, approvalState: 'submitted' },
        { id: 2, role: 'manager' },
        'approve',
      ),
    ).not.toThrow();
  });
  it('preserves a monthly anchor across short months and leap years', () => {
    expect(nextOccurrence('2026-01-31', 'monthly', '2026-01-31')).toBe(
      '2026-02-28',
    );
    expect(nextOccurrence('2026-02-28', 'monthly', '2026-01-31')).toBe(
      '2026-03-31',
    );
    expect(nextOccurrence('2024-01-31', 'monthly', '2024-01-31')).toBe(
      '2024-02-29',
    );
  });
  it('rejects invalid dates instead of normalizing them into another month', () => {
    expect(() => validDay('2026-02-31')).toThrow();
    expect(() =>
      nextOccurrence('2026-10-30', 'invalid', '2026-10-30'),
    ).toThrow();
  });
  it('uses Vietnam calendar dates around UTC midnight', () => {
    const date = new Date('2026-10-29T18:30:00Z');
    expect(vietnamDay(date)).toBe('2026-10-30');
    expect(vietnamTimestamp(date)).toBe('2026-10-30 01:30:00');
  });
});
