import { calculateKpi, defaultPolicy, validateKpiPolicy } from './kpi-policy';
import { KpiPolicyService } from './kpi-policy.service';
describe('Configurable KPI', () => {
  it('preserves completion-rate scoring without a configured policy', () => {
    expect(calculateKpi([{ status: 'done' }, { status: 'doing' }]).score).toBe(
      50,
    );
    expect(calculateKpi([]).score).toBe(0);
  });
  it('weights completed priority and caps the volume component', () => {
    const config = {
      ...defaultPolicy,
      completionWeight: 50,
      onTimeWeight: 30,
      volumeWeight: 20,
      target: 3,
      medium: 1.5,
    };
    expect(
      calculateKpi(
        [
          {
            status: 'done',
            priority: 'medium',
            dueDate: '2026-11-04',
            completedDay: '2026-11-04',
          },
        ],
        config,
      ).score,
    ).toBe(90);
    expect(
      calculateKpi([{ status: 'done', priority: 'high' }], {
        ...defaultPolicy,
        completionWeight: 0,
        volumeWeight: 100,
        target: 0.5,
      }).score,
    ).toBe(100);
  });
  it('marks missing completion dates provisional only when timeliness contributes', () => {
    expect(
      calculateKpi([{ status: 'done' }], {
        ...defaultPolicy,
        completionWeight: 80,
        onTimeWeight: 20,
      }).provisional,
    ).toBe(true);
    expect(calculateKpi([{ status: 'done' }]).provisional).toBe(false);
  });
  it('rejects invalid weights, missing targets and nonnumeric coefficients', () => {
    for (const config of [
      undefined,
      { ...defaultPolicy, completionWeight: 20 },
      { ...defaultPolicy, completionWeight: 0, volumeWeight: 100, target: 0 },
      { ...defaultPolicy, high: NaN },
      { ...defaultPolicy, low: 0 },
    ])
      expect(() => validateKpiPolicy(config as any)).toThrow();
  });
  it('chooses department and position policies before more recent global policies', () => {
    const service = new KpiPolicyService({} as any);
    const settings = {
      snapshots: [],
      assignments: [{ userId: 3, position: 'Nurse' }],
      policies: [
        {
          id: 4,
          departmentId: 0,
          position: '*',
          effectiveFrom: '2026-11-05',
          config: defaultPolicy,
        },
        {
          id: 2,
          departmentId: 10,
          position: 'Nurse',
          effectiveFrom: '2026-11-04',
          config: defaultPolicy,
        },
        {
          id: 3,
          departmentId: 10,
          position: '*',
          effectiveFrom: '2026-11-04',
          config: defaultPolicy,
        },
      ],
    };
    expect(
      service.score([], { id: 3, departmentId: 10 }, settings).policyId,
    ).toBe(2);
  });
  it('uses the frozen result without recalculating it from changed tasks', () => {
    const service = new KpiPolicyService({} as any);
    expect(
      service.score(
        [],
        { id: 3, departmentId: 10 },
        {
          policies: [],
          assignments: [],
          snapshots: [
            { id: 9, userId: 3, result: { score: 82, policyVersion: 2 } },
          ],
        },
      ),
    ).toMatchObject({
      score: 82,
      policyVersion: 2,
      frozen: true,
      snapshotId: 9,
    });
  });
});
