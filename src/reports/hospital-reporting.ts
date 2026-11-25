import { BadRequestException } from '@nestjs/common';

export type Period = 'day' | 'month' | 'year';
export type AggregateRow = { day?: string; departmentId: number | null; departmentName: string | null; total: number | string; emergency?: number | string };
export type ClsAggregateRow = { day: string; serviceType: string | null; serviceGroup: string | null; requested: number | string; performed: number | string; waiting: number | string };
export type BedSnapshot = { active: number | string; occupied: number | string; unknown: number | string; asOf: string };
export type CashRow = { departmentId: number | null; departmentName: string | null; collected: string; refunded: string; invalid: number | string };
export type PharmacyAggregateRow = { name?: string; day?: string; prescriptions?: number | string; dispensed?: number | string; waiting?: number | string };
function cents(value: string) {
  if (!/^-?\d+(\.\d{1,2})?$/.test(String(value))) throw new Error('Invalid money aggregate');
  const negative = String(value).startsWith('-');
  const [whole, fraction = ''] = String(value).replace('-', '').split('.');
  const result = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (result > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Unsafe money aggregate');
  return negative ? -result : result;
}
export function operationalMetrics(bed: BedSnapshot, cash: CashRow[]) {
  const active = count(bed.active), occupied = count(bed.occupied), unknown = count(bed.unknown);
  if (occupied > active || !/^\d{4}-\d{2}-\d{2}T/.test(bed.asOf)) throw new Error('Invalid bed snapshot');
  let collected = 0n, refunded = 0n, invalid = 0;
  const departments = cash.map(row => {
    const incoming = cents(row.collected), outgoing = cents(row.refunded);
    if (incoming < 0n || outgoing < 0n) throw new Error('Invalid cash direction');
    collected += incoming; refunded += outgoing; invalid += count(row.invalid);
    return { id: row.departmentId, name: row.departmentName, revenue: Number(incoming - outgoing) / 100 };
  });
  if (collected > BigInt(Number.MAX_SAFE_INTEGER) || refunded > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error('Unsafe money total');
  return { bedSnapshot: { active, occupied, asOf: bed.asOf },
    bedOccupancy: active > 0 && unknown === 0 ? Math.round(occupied / active * 10000) / 100 : null,
    revenue: invalid === 0 ? Number(collected - refunded) / 100 : null,
    cash: { collected: Number(collected) / 100, refunded: Number(refunded) / 100, invalid }, departments };
}
export function reportRange(period: string, date: string) {
  if (!['day', 'month', 'year'].includes(period) || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new BadRequestException('Kỳ hoặc ngày báo cáo không hợp lệ');
  const value = new Date(`${date}T00:00:00Z`);
  if (!Number.isFinite(value.getTime()) || value.toISOString().slice(0, 10) !== date || value.getUTCFullYear() < 2000 || value.getUTCFullYear() > 2100) throw new BadRequestException('Ngày báo cáo không hợp lệ');
  const start = new Date(value);
  if (period === 'month') start.setUTCDate(1);
  if (period === 'year') start.setUTCMonth(0, 1);
  const end = new Date(start);
  if (period === 'day') end.setUTCDate(end.getUTCDate() + 1);
  if (period === 'month') end.setUTCMonth(end.getUTCMonth() + 1);
  if (period === 'year') end.setUTCFullYear(end.getUTCFullYear() + 1);
  return { start, end };
}
function count(value: number | string | undefined) {
  const result = Number(value ?? 0);
  if (!Number.isSafeInteger(result) || result < 0) throw new Error('Invalid aggregate count');
  return result;
}
export function aggregateClsReport(rows: ClsAggregateRow[], range: ReturnType<typeof reportRange>, asOf: string) {
  const series = new Map<string, { day: string; requested: number; performed: number; waiting: number }>();
  for (const date = new Date(range.start); date < range.end && date.toISOString().slice(0, 10) <= asOf.slice(0, 10); date.setUTCDate(date.getUTCDate() + 1)) {
    const day = date.toISOString().slice(0, 10);
    series.set(day, { day, requested: 0, performed: 0, waiting: 0 });
  }
  const groups = new Map<string, { name: string; requested: number; performed: number; waiting: number }>();
  const types = new Map<string, { name: string; requested: number }>();
  const totals = { requested: 0, performed: 0, waiting: 0 };
  for (const row of rows) {
    const point = series.get(row.day);
    if (!point) throw new Error('Invalid CLS aggregate date');
    const requested = count(row.requested), performed = count(row.performed), waiting = count(row.waiting);
    const typeName = row.serviceType?.trim() || 'Chưa phân loại';
    const groupName = row.serviceGroup?.trim() || 'Chưa phân nhóm';
    for (const key of ['requested', 'performed', 'waiting'] as const) {
      totals[key] += key === 'requested' ? requested : key === 'performed' ? performed : waiting;
      point[key] += key === 'requested' ? requested : key === 'performed' ? performed : waiting;
      if (!Number.isSafeInteger(totals[key]) || !Number.isSafeInteger(point[key])) throw new Error('Unsafe CLS aggregate total');
    }
    const type = types.get(typeName) ?? { name: typeName, requested: 0 };
    type.requested += requested;
    if (!Number.isSafeInteger(type.requested)) throw new Error('Unsafe CLS aggregate total');
    types.set(typeName, type);
    const groupKey = `${typeName}\u0000${groupName}`;
    const group = groups.get(groupKey) ?? { name: groupName, requested: 0, performed: 0, waiting: 0 };
    group.requested += requested; group.performed += performed; group.waiting += waiting;
    if (!Number.isSafeInteger(group.requested) || !Number.isSafeInteger(group.performed) || !Number.isSafeInteger(group.waiting)) throw new Error('Unsafe CLS aggregate total');
    groups.set(groupKey, group);
  }
  const byServiceGroup = [...groups.values()].sort((a, b) => b.requested - a.requested || a.name.localeCompare(b.name)).slice(0, 12);
  const byServiceType = [...types.values()].sort((a, b) => b.requested - a.requested || a.name.localeCompare(b.name));
  return { ...totals, trend: [...series.values()], byServiceType, byServiceGroup };
}
export function aggregateHospitalReport(sets: AggregateRow[][], range: ReturnType<typeof reportRange>, asOf: string) {
  const departments = new Map<string, { id: number | null; name: string; visits: number; admissions: number; discharges: number; currentInpatients: number; revenue: number | null }>();
  const series = new Map<string, { day: string; visits: number; admissions: number }>();
  for (const d = new Date(range.start); d < range.end && d.toISOString().slice(0, 10) <= asOf.slice(0, 10); d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.toISOString().slice(0, 10); series.set(day, { day, visits: 0, admissions: 0 });
  }
  const metrics = { visits: 0, admissions: 0, discharges: 0, currentInpatients: 0, bedOccupancy: null as number | null, revenue: null as number | null };
  let emergency = 0;
  const keys = ['visits', 'admissions', 'discharges', 'currentInpatients'] as const;
  sets.slice(0, 4).forEach((rows, index) => {
    const key = keys[index];
    for (const row of rows) {
      const total = count(row.total);
      const id = row.departmentId == null ? null : Number(row.departmentId);
      const mapKey = id == null ? 'unknown' : String(id);
      const department = departments.get(mapKey) ?? { id, name: row.departmentName?.trim() || 'Chưa xác định khoa/phòng', visits: 0, admissions: 0, discharges: 0, currentInpatients: 0, revenue: null };
      department[key] += total; metrics[key] += total; departments.set(mapKey, department);
      if (key === 'visits') emergency += count(row.emergency);
      if (row.day && (key === 'visits' || key === 'admissions')) {
        const point = series.get(row.day);
        if (point) point[key] += total;
      }
    }
  });
  if (emergency > metrics.visits) throw new Error('Invalid visit breakdown');
  return {
    metrics,
    trend: [...series.values()],
    breakdown: { routine: metrics.visits - emergency, emergency },
    departments: [...departments.values()].sort((a, b) => b.visits - a.visits || b.admissions - a.admissions || a.name.localeCompare(b.name)),
  };
}

// Fixed, reviewed SELECTs only. Credentials cannot supply SQL or identifiers.
// Date boundaries are parameters; no patient names or identifiers are returned.
export const HOSPITAL_REPORT_SQL = `
SET LOCK_TIMEOUT 2000;
DECLARE @AsOf datetime2 = CASE WHEN @EndDate > SYSDATETIME() THEN SYSDATETIME() ELSE @EndDate END;
SELECT CONVERT(char(10),k.NgayKham,23) AS day,k.PhongBan_Id AS departmentId,p.TenPhongBan AS departmentName,
 COUNT_BIG(*) AS total,SUM(CONVERT(bigint,CASE WHEN k.KhamCapCuu=1 THEN 1 ELSE 0 END)) AS emergency
FROM dbo.KhamBenh k LEFT JOIN dbo.DM_PhongBan p ON p.PhongBan_Id=k.PhongBan_Id
WHERE k.NgayKham>=@StartDate AND k.NgayKham<@EndDate AND k.NgayKham<=@AsOf
GROUP BY CONVERT(char(10),k.NgayKham,23),k.PhongBan_Id,p.TenPhongBan OPTION(MAXDOP 1);

SELECT CONVERT(char(10),b.NgayVaoVien,23) AS day,b.KhoaVao_Id AS departmentId,p.TenPhongBan AS departmentName,COUNT_BIG(*) AS total
FROM dbo.BenhAn b LEFT JOIN dbo.DM_PhongBan p ON p.PhongBan_Id=b.KhoaVao_Id
WHERE b.NgayVaoVien>=@StartDate AND b.NgayVaoVien<@EndDate AND b.NgayVaoVien<=@AsOf
 AND b.TrangThai IN ('DangDieuTri','DaXuatVien','DaKhoa')
 AND EXISTS(SELECT 1 FROM dbo.NoiTru_NhapVien n WHERE n.BenhAn_Id=b.BenhAn_Id)
GROUP BY CONVERT(char(10),b.NgayVaoVien,23),b.KhoaVao_Id,p.TenPhongBan OPTION(MAXDOP 1);

SELECT CONVERT(char(10),b.NgayRaVien,23) AS day,b.KhoaRa_Id AS departmentId,p.TenPhongBan AS departmentName,COUNT_BIG(*) AS total
FROM dbo.BenhAn b LEFT JOIN dbo.DM_PhongBan p ON p.PhongBan_Id=b.KhoaRa_Id
WHERE b.NgayRaVien>=@StartDate AND b.NgayRaVien<@EndDate AND b.NgayRaVien<=@AsOf
 AND b.TrangThai IN ('DangDieuTri','DaXuatVien','DaKhoa')
 AND EXISTS(SELECT 1 FROM dbo.NoiTru_NhapVien n WHERE n.BenhAn_Id=b.BenhAn_Id)
GROUP BY CONVERT(char(10),b.NgayRaVien,23),b.KhoaRa_Id,p.TenPhongBan OPTION(MAXDOP 1);

;WITH ActiveAdmissions AS (
 SELECT b.BenhAn_Id,b.KhoaVao_Id
 FROM dbo.BenhAn b
 WHERE b.NgayVaoVien<@AsOf AND (b.NgayRaVien IS NULL OR b.NgayRaVien>=@AsOf)
 AND b.TrangThai IN ('DangDieuTri','DaXuatVien','DaKhoa')
 AND EXISTS(SELECT 1 FROM dbo.NoiTru_NhapVien n WHERE n.BenhAn_Id=b.BenhAn_Id)
), CurrentStays AS (
 SELECT x.BenhAn_Id,x.PhongBan_Id,
 ROW_NUMBER() OVER(PARTITION BY x.BenhAn_Id ORDER BY x.ThoiGianVao DESC,x.LuuTru_Id DESC) AS position
 FROM dbo.NoiTru_LuuTru x
 INNER JOIN ActiveAdmissions a ON a.BenhAn_Id=x.BenhAn_Id
 WHERE x.NgayVao<@AsOf AND (x.NgayRa IS NULL OR x.NgayRa>=@AsOf)
)
SELECT COALESCE(l.PhongBan_Id,b.KhoaVao_Id) AS departmentId,p.TenPhongBan AS departmentName,COUNT_BIG(*) AS total
FROM ActiveAdmissions b
LEFT JOIN CurrentStays l ON l.BenhAn_Id=b.BenhAn_Id AND l.position=1
LEFT JOIN dbo.DM_PhongBan p ON p.PhongBan_Id=COALESCE(l.PhongBan_Id,b.KhoaVao_Id)
GROUP BY COALESCE(l.PhongBan_Id,b.KhoaVao_Id),p.TenPhongBan OPTION(MAXDOP 1);
SELECT CONVERT(varchar(19),@AsOf,126) AS asOf;
`;

// Bed flags are a live snapshot, not a historical patient-day occupancy measure.
// Cash is VND paid receipts (including advances), less paid refunds. VAT/HIS
// mirror tables are deliberately not added to avoid counting receipts twice.
export const HOSPITAL_OPERATIONAL_SQL = `
SELECT COUNT_BIG(CASE WHEN TamNgung=0 THEN 1 END) AS active,
 COUNT_BIG(CASE WHEN TamNgung=0 AND GiuongTrong=0 THEN 1 END) AS occupied,
 COUNT_BIG(CASE WHEN TamNgung IS NULL OR (TamNgung=0 AND GiuongTrong IS NULL) THEN 1 END) AS unknown,
 CONVERT(varchar(19),SYSDATETIME(),126) AS asOf
FROM dbo.DM_GiuongBenh OPTION(MAXDOP 1);

;WITH Events AS (
 SELECT h.NoiPhatSinh_Id AS departmentId,
 CASE WHEN h.LoaiHoaDon<>'H' AND h.TienTe_Id='VND' AND h.GiaTriThucThu>=0 THEN CONVERT(decimal(28,2),h.GiaTriThucThu) ELSE CONVERT(decimal(28,2),0) END AS collected,
 CASE WHEN h.LoaiHoaDon='H' AND h.TienTe_Id='VND' THEN ABS(CONVERT(decimal(28,2),h.GiaTriThucThu)) ELSE CONVERT(decimal(28,2),0) END AS refunded,
 CASE WHEN h.TienTe_Id IS NULL OR h.TienTe_Id<>'VND' OR h.GiaTriThucThu IS NULL OR h.LoaiHoaDon IS NULL OR (h.LoaiHoaDon<>'H' AND h.GiaTriThucThu<0) OR (h.HoanTra=1 AND h.LoaiHoaDon<>'H' AND h.NgayTra IS NULL) THEN 1 ELSE 0 END AS invalid
 FROM dbo.HoaDon h
 WHERE h.NgayHoaDon>=@StartDate AND h.NgayHoaDon<@EndDate AND h.NgayHoaDon<=@AsOf
 AND h.DaThanhToan=1 AND h.HuyHoaDon=0
 UNION ALL
 SELECT h.NoiPhatSinh_Id,CONVERT(decimal(28,2),0),
 CASE WHEN h.TienTe_Id='VND' THEN ABS(CONVERT(decimal(28,2),CASE WHEN h.HoanTra=1 THEN h.GiaTriThucThu ELSE d.amount END)) ELSE CONVERT(decimal(28,2),0) END,
 CASE WHEN h.TienTe_Id IS NULL OR h.TienTe_Id<>'VND' OR (h.HoanTra=1 AND h.GiaTriThucThu IS NULL) THEN 1 ELSE 0 END
 FROM dbo.HoaDon h
 OUTER APPLY(SELECT SUM(CONVERT(decimal(28,2),x.GiaTriThucThu)) AS amount FROM dbo.HoaDonChiTiet x WHERE x.HoaDon_Id=h.HoaDon_Id AND x.DaHoanTra=1)d
 WHERE h.NgayTra>=@StartDate AND h.NgayTra<@EndDate AND h.NgayTra<=@AsOf
 AND h.DaThanhToan=1 AND h.HuyHoaDon=0 AND h.LoaiHoaDon<>'H'
 AND (h.HoanTra=1 OR d.amount>0)
 AND NOT EXISTS(SELECT 1 FROM dbo.HoaDon r WHERE r.LoaiHoaDon='H' AND r.DaThanhToan=1 AND r.HuyHoaDon=0 AND (r.HoaDonLienQuan_Id=h.HoaDon_Id OR r.HoaDon_Id=h.HoaDonLienQuan_Id))
)
SELECT e.departmentId,p.TenPhongBan AS departmentName,
 CONVERT(varchar(50),SUM(e.collected)) AS collected,CONVERT(varchar(50),SUM(e.refunded)) AS refunded,SUM(CONVERT(bigint,e.invalid)) AS invalid
FROM Events e LEFT JOIN dbo.DM_PhongBan p ON p.PhongBan_Id=e.departmentId
GROUP BY e.departmentId,p.TenPhongBan OPTION(MAXDOP 1);
`;

export const HOSPITAL_CLS_SQL = `
SELECT CONVERT(char(10),c.NgayYeuCau,23) AS day,
 l.TenLoaiDichVu AS serviceType,n.TenNhomDichVu AS serviceGroup,
 COUNT_BIG(*) AS requested,
 SUM(ISNULL(executed.performed,0)) AS performed,
 SUM(CONVERT(bigint,CASE WHEN c.TrangThai='ChuaKetQua' THEN 1 ELSE 0 END)) AS waiting
FROM dbo.CLSYeuCau c
JOIN dbo.DM_NhomDichVu n ON n.NhomDichVu_Id=c.NhomDichVu_Id
JOIN dbo.DM_LoaiDichVu l ON l.LoaiDichVu_Id=n.LoaiDichVu_Id
OUTER APPLY(SELECT COUNT_BIG(*) AS performed FROM dbo.CLSYeuCauChiTiet d
 WHERE d.CLSYeuCau_Id=c.CLSYeuCau_Id AND d.TrangThai='DaThucHien' AND ISNULL(d.Huy,0)=0) executed
WHERE c.NgayYeuCau>=@StartDate AND c.NgayYeuCau<@EndDate AND c.NgayYeuCau<=@AsOf
 AND ISNULL(c.HuyYeuCau,0)=0
 AND l.TenLoaiDichVu IN (N'Cận Lâm Sàng',N'Thăm dò chức năng')
GROUP BY CONVERT(char(10),c.NgayYeuCau,23),l.TenLoaiDichVu,n.TenNhomDichVu
OPTION(MAXDOP 1);
`;

export const HOSPITAL_PHARMACY_SQL = `
SELECT CASE WHEN t.LoaiToaThuoc=N'BV' THEN N'Toa BHYT'
            ELSE N'Nhà thuốc' END AS name,
 COUNT_BIG(*) AS prescriptions,
 SUM(CONVERT(bigint,CASE WHEN ISNULL(c.DaXNPhatThuoc,0)=1 THEN 1 ELSE 0 END)) AS dispensed
FROM dbo.KhamBenh_ToaThuoc t
LEFT JOIN dbo.ChungTu c ON c.ChungTu_Id=t.ChungTuPhatThuoc_Id
WHERE t.NgayToaThuoc>=@StartDate AND t.NgayToaThuoc<@EndDate
 AND t.NgayToaThuoc<=@AsOf AND ISNULL(t.HuyToaThuoc,0)=0
GROUP BY CASE WHEN t.LoaiToaThuoc=N'BV' THEN N'Toa BHYT'
              ELSE N'Nhà thuốc' END
OPTION(MAXDOP 1);

SELECT CONVERT(char(10),x.day,23) AS day,
 SUM(x.prescriptions) AS prescriptions,SUM(x.dispensed) AS dispensed
FROM (
 SELECT CONVERT(char(10),t.NgayToaThuoc,23) AS day,COUNT_BIG(*) AS prescriptions,CONVERT(bigint,0) AS dispensed
 FROM dbo.KhamBenh_ToaThuoc t
 WHERE t.NgayToaThuoc>=@StartDate AND t.NgayToaThuoc<@EndDate
 AND t.NgayToaThuoc<=@AsOf AND ISNULL(t.HuyToaThuoc,0)=0
 GROUP BY CONVERT(char(10),t.NgayToaThuoc,23)
 UNION ALL
 SELECT CONVERT(char(10),c.NgayXNPhatThuoc,23) AS day,CONVERT(bigint,0) AS prescriptions,
 COUNT_BIG(DISTINCT c.ChungTu_Id) AS dispensed
 FROM dbo.His_ChungTu c
 WHERE c.NgayXNPhatThuoc>=@StartDate AND c.NgayXNPhatThuoc<@EndDate
 AND c.NgayXNPhatThuoc<=@AsOf AND ISNULL(c.DaXNPhatThuoc,0)=1
 GROUP BY CONVERT(char(10),c.NgayXNPhatThuoc,23)
) x
GROUP BY CONVERT(char(10),x.day,23)
OPTION(MAXDOP 1);
`;

export function aggregatePharmacyReport(summaryRows: PharmacyAggregateRow[], trendRows: PharmacyAggregateRow[], range: ReturnType<typeof reportRange>, asOf: string) {
  const trend = new Map<string, { day: string; prescriptions: number; dispensed: number }>();
  for (const date = new Date(range.start); date < range.end && date.toISOString().slice(0, 10) <= asOf.slice(0, 10); date.setUTCDate(date.getUTCDate() + 1)) {
    const day = date.toISOString().slice(0, 10);
    trend.set(day, { day, prescriptions: 0, dispensed: 0 });
  }
  let prescriptions = 0;
  let dispensed = 0;
  let waiting = 0;
  const categories = new Map<string, { name: string; prescriptions: number; dispensed: number; waiting: number }>();
  for (const row of summaryRows) {
    const name = row.name?.trim() || 'Chưa phân loại';
    const prescriptionsRow = count(row.prescriptions);
    const dispensedRow = count(row.dispensed);
    const category = categories.get(name) ?? { name, prescriptions: 0, dispensed: 0, waiting: 0 };
    category.prescriptions += prescriptionsRow;
    category.dispensed += dispensedRow;
    category.waiting += Math.max(0, prescriptionsRow - dispensedRow);
    categories.set(name, category);
    prescriptions += prescriptionsRow;
    dispensed += dispensedRow;
    waiting += Math.max(0, prescriptionsRow - dispensedRow);
  }
  for (const row of trendRows) {
    const prescriptionsRow = count(row.prescriptions);
    const dispensedRow = count(row.dispensed);
    if (row.day) {
      const point = trend.get(row.day);
      if (point) {
        point.prescriptions += prescriptionsRow;
        point.dispensed += dispensedRow;
      }
    }
  }
  if (!Number.isSafeInteger(prescriptions) || !Number.isSafeInteger(dispensed) || !Number.isSafeInteger(waiting)) throw new Error('Unsafe pharmacy aggregate');
  return { prescriptions, dispensed, waiting, categories: [...categories.values()].sort((a, b) => b.prescriptions - a.prescriptions), trend: [...trend.values()] };
}

// Aggregate detail rows once for broad ranges; keep the indexed daily lookup unchanged.
export const HOSPITAL_HISTORICAL_CLS_SQL = `
;WITH Requested AS (
 SELECT c.CLSYeuCau_Id,c.NgayYeuCau,c.TrangThai,l.TenLoaiDichVu,n.TenNhomDichVu
 FROM dbo.CLSYeuCau c
 JOIN dbo.DM_NhomDichVu n ON n.NhomDichVu_Id=c.NhomDichVu_Id
 JOIN dbo.DM_LoaiDichVu l ON l.LoaiDichVu_Id=n.LoaiDichVu_Id
 WHERE c.NgayYeuCau>=@StartDate AND c.NgayYeuCau<@EndDate AND c.NgayYeuCau<=@AsOf
 AND ISNULL(c.HuyYeuCau,0)=0
 AND l.TenLoaiDichVu IN (N'Cận Lâm Sàng',N'Thăm dò chức năng')
), Performed AS (
 SELECT d.CLSYeuCau_Id,COUNT_BIG(*) AS performed
 FROM dbo.CLSYeuCauChiTiet d
 INNER JOIN Requested c ON c.CLSYeuCau_Id=d.CLSYeuCau_Id
 WHERE d.TrangThai='DaThucHien' AND ISNULL(d.Huy,0)=0
 GROUP BY d.CLSYeuCau_Id
)
SELECT CONVERT(char(10),c.NgayYeuCau,23) AS day,
 c.TenLoaiDichVu AS serviceType,c.TenNhomDichVu AS serviceGroup,
 COUNT_BIG(*) AS requested,SUM(ISNULL(d.performed,0)) AS performed,
 SUM(CONVERT(bigint,CASE WHEN c.TrangThai='ChuaKetQua' THEN 1 ELSE 0 END)) AS waiting
FROM Requested c LEFT JOIN Performed d ON d.CLSYeuCau_Id=c.CLSYeuCau_Id
GROUP BY CONVERT(char(10),c.NgayYeuCau,23),c.TenLoaiDichVu,c.TenNhomDichVu
OPTION(MAXDOP 2, HASH JOIN, RECOMPILE);

`;

// Filter refund invoices before grouping details for broad reporting ranges.
export const HOSPITAL_HISTORICAL_OPERATIONAL_SQL = `

SELECT COUNT_BIG(CASE WHEN TamNgung=0 THEN 1 END) AS active,
 COUNT_BIG(CASE WHEN TamNgung=0 AND GiuongTrong=0 THEN 1 END) AS occupied,
 COUNT_BIG(CASE WHEN TamNgung IS NULL OR (TamNgung=0 AND GiuongTrong IS NULL) THEN 1 END) AS unknown,
 CONVERT(varchar(19),SYSDATETIME(),126) AS asOf
FROM dbo.DM_GiuongBenh OPTION(MAXDOP 2, RECOMPILE);

;WITH Events AS (
 SELECT h.NoiPhatSinh_Id AS departmentId,
 CASE WHEN h.LoaiHoaDon<>'H' AND h.TienTe_Id='VND' AND h.GiaTriThucThu>=0 THEN CONVERT(decimal(28,2),h.GiaTriThucThu) ELSE CONVERT(decimal(28,2),0) END AS collected,
 CASE WHEN h.LoaiHoaDon='H' AND h.TienTe_Id='VND' THEN ABS(CONVERT(decimal(28,2),h.GiaTriThucThu)) ELSE CONVERT(decimal(28,2),0) END AS refunded,
 CASE WHEN h.TienTe_Id IS NULL OR h.TienTe_Id<>'VND' OR h.GiaTriThucThu IS NULL OR h.LoaiHoaDon IS NULL OR (h.LoaiHoaDon<>'H' AND h.GiaTriThucThu<0) OR (h.HoanTra=1 AND h.LoaiHoaDon<>'H' AND h.NgayTra IS NULL) THEN 1 ELSE 0 END AS invalid
 FROM dbo.HoaDon h
 WHERE h.NgayHoaDon>=@StartDate AND h.NgayHoaDon<@EndDate AND h.NgayHoaDon<=@AsOf
 AND h.DaThanhToan=1 AND h.HuyHoaDon=0
 UNION ALL
 SELECT h.NoiPhatSinh_Id,CONVERT(decimal(28,2),0),
 CASE WHEN h.TienTe_Id='VND' THEN ABS(CONVERT(decimal(28,2),CASE WHEN h.HoanTra=1 THEN h.GiaTriThucThu ELSE d.amount END)) ELSE CONVERT(decimal(28,2),0) END,
 CASE WHEN h.TienTe_Id IS NULL OR h.TienTe_Id<>'VND' OR (h.HoanTra=1 AND h.GiaTriThucThu IS NULL) THEN 1 ELSE 0 END
 FROM dbo.HoaDon h
 LEFT JOIN (
 SELECT x.HoaDon_Id,SUM(CONVERT(decimal(28,2),x.GiaTriThucThu)) AS amount
 FROM dbo.HoaDonChiTiet x INNER JOIN dbo.HoaDon y ON y.HoaDon_Id=x.HoaDon_Id
 WHERE x.DaHoanTra=1 AND y.NgayTra>=@StartDate AND y.NgayTra<@EndDate AND y.NgayTra<=@AsOf
 AND y.DaThanhToan=1 AND y.HuyHoaDon=0 AND y.LoaiHoaDon<>'H'
 GROUP BY x.HoaDon_Id
 )d ON d.HoaDon_Id=h.HoaDon_Id
 WHERE h.NgayTra>=@StartDate AND h.NgayTra<@EndDate AND h.NgayTra<=@AsOf
 AND h.DaThanhToan=1 AND h.HuyHoaDon=0 AND h.LoaiHoaDon<>'H'
 AND (h.HoanTra=1 OR d.amount>0)
 AND NOT EXISTS(SELECT 1 FROM dbo.HoaDon r WHERE r.LoaiHoaDon='H' AND r.DaThanhToan=1 AND r.HuyHoaDon=0 AND (r.HoaDonLienQuan_Id=h.HoaDon_Id OR r.HoaDon_Id=h.HoaDonLienQuan_Id))
)
SELECT e.departmentId,p.TenPhongBan AS departmentName,
 CONVERT(varchar(50),SUM(e.collected)) AS collected,CONVERT(varchar(50),SUM(e.refunded)) AS refunded,SUM(CONVERT(bigint,e.invalid)) AS invalid
FROM Events e LEFT JOIN dbo.DM_PhongBan p ON p.PhongBan_Id=e.departmentId
GROUP BY e.departmentId,p.TenPhongBan OPTION(MAXDOP 2, RECOMPILE);
`;
