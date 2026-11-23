import { FPT_DASHBOARD_SQL, fptDashboardSummary } from './fpt-dashboard';

describe('FPT reference aggregates', () => {
  const rows = [
    { name: 'KHAMBENH', value: '1756' }, { name: 'CAPCUU', value: '21' },
    { name: 'NAMVIEN', value: '825' }, { name: 'DOANHTHU', value: '202411481' },
  ];
  it('preserves the exact source values instead of recomputing different definitions', () => {
    expect(fptDashboardSummary(rows, '2026-11-23')).toEqual({ source: 'fpt-dashboard', reportDate: '2026-11-23', visits: 1756, emergency: 21, inpatients: 825, revenue: 202411481 });
    expect(FPT_DASHBOARD_SQL).toContain("d.BENHVIEN_ID=N'HUUNGHI'");
    expect(FPT_DASHBOARD_SQL).not.toMatch(/\b(UPDATE|INSERT|DELETE|EXEC)\b/i);
  });
  it('preserves a negative FPT revenue without allowing negative patient counts', () => {
    expect(fptDashboardSummary(rows.map(r => r.name === 'DOANHTHU' ? {...r,value:'-100'} : r), '2026-11-23').revenue).toBe(-100);
  });
  it('rejects incomplete, duplicate, null, negative and unsafe aggregates', () => {
    for (const invalid of [rows.slice(1), [...rows, rows[0]], rows.map((r,i) => i ? r : {...r,value:null}), rows.map((r,i) => i ? r : {...r,value:'-1'}), rows.map((r,i) => i ? r : {...r,value:'9007199254740992'})]) {
      expect(() => fptDashboardSummary(invalid, '2026-11-23')).toThrow();
    }
  });
});
