import { HospitalOperationsService } from './hospital-operations.service';
describe('Equipment assignment scope', () => {
  const original = process.env.HOSPITAL_OPERATIONS_ENABLED;
  beforeEach(() => {
    process.env.HOSPITAL_OPERATIONS_ENABLED = 'true';
  });
  afterEach(() => {
    if (original === undefined) delete process.env.HOSPITAL_OPERATIONS_ENABLED;
    else process.env.HOSPITAL_OPERATIONS_ENABLED = original;
  });
  function fixture(member = false) {
    const item = {
      id: 31,
      departmentId: 10,
      assigneeId: 3,
      checklist: '[]',
      active: true,
    };
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('FROM organization_members'))
        return member ? [{ allowed: 1 }] : [];
      return [item];
    });
    const db = { query, transaction: (fn: any) => fn({ query }) };
    return {
      service: new HospitalOperationsService(db as any, {} as any),
      query,
    };
  }
  it('denies another employee in the same department when opening a QR link', async () => {
    const { service } = fixture();
    await expect(
      service.equipmentByQr(
        { id: 6, role: 'staff', departmentId: 10 } as any,
        'qr',
      ),
    ).rejects.toThrow();
  });
  it('does not grant a leader access to equipment of an unrelated team', async () => {
    const { service } = fixture();
    const actor = { id: 5, role: 'leader', departmentId: 10 } as any;
    await expect(service.equipmentByQr(actor, 'qr')).rejects.toThrow();
    await expect(
      service.inspectEquipment(actor, 31, { results: [] } as any),
    ).rejects.toThrow();
    await expect(
      service.maintainEquipment(actor, 31, {
        notes: 'Regular maintenance',
      } as any),
    ).rejects.toThrow();
  });
  it('allows the assigned employee and a verified team leader to open the equipment', async () => {
    const { service, query } = fixture(true);
    await expect(
      service.equipmentByQr(
        { id: 3, role: 'staff', departmentId: 10 } as any,
        'qr',
      ),
    ).resolves.toMatchObject({ id: 31 });
    await expect(
      service.equipmentByQr(
        { id: 5, role: 'leader', departmentId: 10 } as any,
        'qr',
      ),
    ).resolves.toMatchObject({ id: 31 });
    expect(
      query.mock.calls.some((call) =>
        call[0].includes('memberUser.departmentId=ot.departmentId'),
      ),
    ).toBe(true);
  });
  it('revokes old team scope after the leader moves to another department', async () => {
    const { service } = fixture(true);
    await expect(
      service.equipmentByQr(
        { id: 5, role: 'leader', departmentId: 20 } as any,
        'qr',
      ),
    ).rejects.toThrow();
  });
});
