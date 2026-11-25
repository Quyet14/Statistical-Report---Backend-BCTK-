import { reportRange, aggregateClsReport, aggregateHospitalReport, aggregatePharmacyReport, operationalMetrics } from './hospital-reporting';
import { HospitalReportsController } from './hospital-reports.controller';
import { ROLES_KEY } from '../common/decorators/roles.decorator';
describe('hospital reporting', () => {
  it('calculates live active bed ratio and exact net cash, including a negative net period', () => {
    const bed = { active: '200', occupied: '125', unknown: '0', asOf: '2026-11-19T10:00:00' };
    const row = { departmentId: 1, departmentName: 'Khoa A', collected: '100.10', refunded: '30.05', invalid: 0 };
    const result = operationalMetrics(bed, [row, { ...row, departmentId: 2, collected: '0.20', refunded: '0.10' }]);
    expect(result.bedOccupancy).toBe(62.5);
    expect(result.revenue).toBe(70.15);
    expect(result.cash.collected).toBe(100.3);
    expect(result.departments[0].revenue).toBe(70.05);
    expect(operationalMetrics(bed, [{ ...row, collected: '0', refunded: '100' }]).revenue).toBe(-100);
    expect(operationalMetrics({ ...bed, active: 0, occupied: 0 }, []).bedOccupancy).toBeNull();
    expect(operationalMetrics({ ...bed, unknown: 1 }, []).bedOccupancy).toBeNull();
    expect(operationalMetrics(bed, [{ ...row, invalid: 1 }]).revenue).toBeNull();
    expect(() => operationalMetrics(bed, [{ ...row, collected: '9007199254740992' }])).toThrow();
    expect(() => operationalMetrics({ ...bed, occupied: 201 }, [])).toThrow();
  });
  it('validates dates and uses half-open day/month/year ranges', () => {
    expect(reportRange('month', '2024-02-29').end.toISOString().slice(0, 10)).toBe('2024-03-01');
    expect(reportRange('year', '2026-11-19').start.toISOString().slice(0, 10)).toBe('2026-01-01');
    expect(reportRange('day', '2026-12-31').end.toISOString().slice(0, 10)).toBe('2027-01-01');
    for (const date of ['2026-02-30', '2026-13-01', "2026-01-01';DROP TABLE x", '1999-01-01']) expect(() => reportRange('day', date)).toThrow();
    expect(() => reportRange('unbounded', '2026-01-01')).toThrow();
  });
  it('aggregates flows and snapshots separately and never invents financial or occupancy values', () => {
    const report = aggregateHospitalReport([
      [{ day: '2026-11-01', departmentId: 1, departmentName: 'Khoa A', total: '5', emergency: '2' }],
      [{ day: '2026-11-02', departmentId: 1, departmentName: 'Khoa A', total: 2 }],
      [{ departmentId: 2, departmentName: 'Khoa B', total: 1 }],
      [{ departmentId: 2, departmentName: 'Khoa B', total: 8 }],
    ], reportRange('month', '2026-11-19'), '2026-11-03T10:00:00');
    expect(report.metrics).toEqual({ visits: 5, admissions: 2, discharges: 1, currentInpatients: 8, revenue: null, bedOccupancy: null });
    expect(report.breakdown).toEqual({ routine: 3, emergency: 2 });
    expect(report.trend).toHaveLength(3);
    expect(report.departments[1].currentInpatients).toBe(8);
    expect(JSON.stringify(report)).not.toContain('BenhNhan');
  });
  it('aggregates pharmacy prescriptions, dispensed documents, waiting documents, and trends', () => {
    const range = reportRange('day', '2026-11-19');
    const result = aggregatePharmacyReport(
      [{ name: 'Toa BHYT', prescriptions: '12', dispensed: '8' }],
      [
        { day: '2026-11-19', prescriptions: '12', dispensed: '8' },
        { day: '2026-11-19', prescriptions: '0', dispensed: '2' },
      ],
      range,
      '2026-11-19T10:00:00',
    );
    expect(result).toMatchObject({ prescriptions: 12, dispensed: 8, waiting: 4, trend: [{ day: '2026-11-19', prescriptions: 12, dispensed: 10 }] });
  });
  it('aggregates CLS orders, performed services, waiting results, trends, and service groups', () => {
    const range = reportRange('month', '2026-11-19');
    const cls = aggregateClsReport([
      { day: '2026-11-01', serviceType: 'Cận Lâm Sàng', serviceGroup: 'Xét nghiệm', requested: '4', performed: '3', waiting: '1' },
      { day: '2026-11-01', serviceType: 'Cận Lâm Sàng', serviceGroup: 'Siêu âm', requested: 2, performed: 1, waiting: 0 },
      { day: '2026-11-02', serviceType: 'Thăm dò chức năng', serviceGroup: 'Điện tim', requested: 3, performed: 2, waiting: 1 },
    ], range, '2026-11-02T10:00:00');
    expect(cls).toEqual({
      requested: 9, performed: 6, waiting: 2,
      trend: [
        { day: '2026-11-01', requested: 6, performed: 4, waiting: 1 },
        { day: '2026-11-02', requested: 3, performed: 2, waiting: 1 },
      ],
      byServiceType: [
        { name: 'Cận Lâm Sàng', requested: 6 },
        { name: 'Thăm dò chức năng', requested: 3 },
      ],
      byServiceGroup: [
        { name: 'Xét nghiệm', requested: 4, performed: 3, waiting: 1 },
        { name: 'Điện tim', requested: 3, performed: 2, waiting: 1 },
        { name: 'Siêu âm', requested: 2, performed: 1, waiting: 0 },
      ],
    });
    expect(() => aggregateClsReport([{ day: '2026-12-01', serviceType: 'CLS', serviceGroup: 'XN', requested: 1, performed: 1, waiting: 0 }], range, '2026-11-02T10:00:00')).toThrow();
    expect(() => aggregateClsReport([{ day: '2026-11-01', serviceType: 'CLS', serviceGroup: 'XN', requested: '-1', performed: 1, waiting: 0 }], range, '2026-11-02T10:00:00')).toThrow();
  });
  it('rejects corrupt or unsafe count values instead of returning misleading totals', () => {
    const range = reportRange('day', '2026-11-19');
    expect(() => aggregateHospitalReport([[{ departmentId: 1, departmentName: null, total: '-1' }]], range, '2026-11-19')).toThrow();
    expect(() => aggregateHospitalReport([[{ departmentId: 1, departmentName: null, total: '9007199254740992' }]], range, '2026-11-19')).toThrow();
  });
  it('restricts the source report endpoint to admin', () => {
    expect(Reflect.getMetadata(ROLES_KEY, HospitalReportsController)).toEqual(['admin']);
  });
});
