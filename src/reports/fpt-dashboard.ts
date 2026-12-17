// Read the same aggregate rows consumed by FPT /Service/GetData?typeDashboard=2.
// Never execute legacy procedures: they may update the dashboard tables.
export const FPT_DASHBOARD_SQL = `
SELECT d.NAME AS name,d.VALUE AS value,d.OLD_VALUE AS oldValue
FROM Dashboard_Core.dbo.BOARDOFMANAGER_DATA d
JOIN Dashboard_Core.dbo.PARAM p ON p.ID=d.PARAM_ID
WHERE d.BENHVIEN_ID=N'HUUNGHI' AND p.DASHBOARD=N'BOARDOFMANAGER'
 AND p.CHART=N'CHUNG' AND d.NAME IN (N'KHAMBENH',N'CAPCUU',N'NAMVIEN',N'DOANHTHU')
OPTION(MAXDOP 1);
`;

export function fptDashboardSummary(rows: { name: string; value: number | string | null; oldValue?: number | string | null }[], reportDate: string) {
  const keys = { KHAMBENH: 'visits', CAPCUU: 'emergency', NAMVIEN: 'inpatients', DOANHTHU: 'revenue' } as const;
  const values = new Map<string, number>();
  for (const row of rows) {
    if (!Object.hasOwn(keys, row.name) || values.has(row.name) || row.value == null || !(row.name === 'DOANHTHU' ? /^-?\d+$/ : /^\d+$/).test(String(row.value))) throw new Error('Invalid FPT summary');
    const value = Number(row.value);
    if (!Number.isSafeInteger(value) || (value < 0 && row.name !== 'DOANHTHU')) throw new Error('Invalid FPT amount');
    values.set(row.name, value);
  }
  if (values.size !== 4) throw new Error('Incomplete FPT summary');
  let previous: { visits: number; emergency: number; inpatients: number; revenue: number } | undefined;
  if (rows.every(row => row.oldValue != null)) {
    try {
      const old = fptDashboardSummary(rows.map(row => ({ name: row.name, value: row.oldValue! })), reportDate);
      previous = { visits: old.visits, emergency: old.emergency, inpatients: old.inpatients, revenue: old.revenue };
    } catch { /* Invalid previous values must never become zero or a misleading comparison. */ }
  }
  return { ...(previous ? { previous } : {}), source: 'fpt-dashboard' as const, reportDate,
    visits: values.get('KHAMBENH')!, emergency: values.get('CAPCUU')!,
    inpatients: values.get('NAMVIEN')!, revenue: values.get('DOANHTHU')!,
  };
}
