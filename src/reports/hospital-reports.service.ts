import { FPT_DASHBOARD_SQL, fptDashboardSummary } from './fpt-dashboard';
import { createHash } from 'node:crypto';
import { BadRequestException, Injectable, Logger, OnModuleDestroy, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as sql from 'mssql';
import { aggregateHospitalReport, aggregateClsReport, aggregatePharmacyReport, operationalMetrics, reportRange, HOSPITAL_REPORT_SQL, HOSPITAL_OPERATIONAL_SQL, HOSPITAL_HISTORICAL_OPERATIONAL_SQL, HOSPITAL_CLS_SQL, HOSPITAL_HISTORICAL_CLS_SQL, HOSPITAL_PHARMACY_SQL, type AggregateRow, type ClsAggregateRow, type PharmacyAggregateRow, type BedSnapshot, type CashRow } from './hospital-reporting';

@Injectable()
export class HospitalReportsService implements OnModuleDestroy {
  private readonly logger = new Logger(HospitalReportsService.name);
  private listeners = 0;
  private failures = new Map<string, { until: number; error: unknown }>();
  private pool: sql.ConnectionPool | null = null;
  private connecting: Promise<sql.ConnectionPool> | null = null;
  private cache = new Map<string, { expires: number; data: unknown; nextRefresh?: number }>();
  private pending = new Map<string, Promise<unknown>>();
  constructor(private readonly config: ConfigService) {}

  private connection() {
    if (this.pool?.connected) return Promise.resolve(this.pool);
    if (this.connecting) return this.connecting;
    this.pool = null;
    for (const key of ['HOST', 'DATABASE', 'USERNAME', 'PASSWORD']) if (!this.config.get<string>(`HIS_REPORT_${key}`)) throw new ServiceUnavailableException({ code: 'HIS_NOT_CONFIGURED', message: 'Chưa đủ cấu hình kết nối SQL báo cáo tại backend' });
    const port = Number(this.config.get('HIS_REPORT_PORT') || 1433);
    if (!Number.isInteger(port) || port < 1 || port > 65535 || this.config.get('HIS_REPORT_DRIVER') !== 'mssql') throw new ServiceUnavailableException('Cấu hình SQL báo cáo không hợp lệ');
    const bounded = (key: string, fallback: number, max: number) => { const v = Number(this.config.get(key) || fallback); return Number.isInteger(v) && v > 0 ? Math.min(v, max) : fallback; };
    const pool = new sql.ConnectionPool({
      server: this.config.get<string>('HIS_REPORT_HOST')!, port,
      database: this.config.get<string>('HIS_REPORT_DATABASE'),
      user: this.config.get<string>('HIS_REPORT_USERNAME'), password: this.config.get<string>('HIS_REPORT_PASSWORD'),
      connectionTimeout: bounded('HIS_REPORT_CONNECTION_TIMEOUT_MS', 5000, 10000),
      requestTimeout: bounded('HIS_REPORT_REQUEST_TIMEOUT_MS', 20000, 25000),
      pool: { min: 0, max: bounded('HIS_REPORT_POOL_MAX', 2, 3), idleTimeoutMillis: 30000 },
      options: { encrypt: true, trustServerCertificate: this.config.get('HIS_REPORT_TRUST_SERVER_CERTIFICATE') === 'true', appName: 'CareOps-ReadOnly-HospitalReports' },
    });
    pool.on('error', () => {
      if (this.pool !== pool) return;
      this.pool = null;
      this.connecting = null;
      void pool.close().catch(() => undefined);
    });
    this.pool = pool;
    let connecting: Promise<sql.ConnectionPool>;
    connecting = pool.connect().then(() => pool).catch(error => {
      if (this.pool === pool) this.pool = null;
      void pool.close().catch(() => undefined);
      throw error;
    }).finally(() => {
      if (this.connecting === connecting) this.connecting = null;
    });
    this.connecting = connecting;
    return connecting;
  }

  private invalidateConnection(pool: sql.ConnectionPool) {
    if (this.pool !== pool) return;
    this.pool = null;
    this.connecting = null;
    void pool.close().catch(() => undefined);
  }

  async overview(period = 'month', date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date()), live = false) {
    const range = reportRange(period, date);
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
    if (range.start > reportRange('day', today).start) throw new BadRequestException('Kỳ báo cáo chưa bắt đầu');
    if (this.config.get('HIS_REPORT_ENABLED') !== 'true') return { status: 'disabled', message: 'Nguồn SQL báo cáo chưa được bật tại backend' };
    const sourceKey = this.config.get('HIS_REPORT_FPT_ENABLED') === 'true' && period === 'day' && date === today ? 'fpt' : 'his';
    const key = `${period}:${range.start.toISOString().slice(0, 10)}:${sourceKey}`;
    const cached = this.cache.get(key);
    if (cached && cached.expires + 300000 > Date.now()) {
      // Refresh in the background while the existing snapshot is still valid.
      // A bounded previous snapshot stays visible while a replacement is pending.
      if (cached.expires - Date.now() <= (live ? 59000 : 55000) && (!cached.nextRefresh || cached.nextRefresh <= Date.now()) && !this.pending.has(key) && this.pending.size < 3) {
        cached.nextRefresh = Date.now() + 1000;
        void this.refresh(key, range, period).catch(() => { cached.nextRefresh = Date.now() + 5000; });
      }
      return cached.data;
    }
    const failure = this.failures.get(key);
    if (failure && failure.until > Date.now()) throw failure.error;
    if (this.pending.has(key)) return this.waitForSnapshot(this.pending.get(key)!, period);
    if (this.pending.size >= 3) throw new ServiceUnavailableException({ code: 'HIS_BUSY', message: 'Nguồn báo cáo đang bận. Vui lòng thử lại sau.' });
    if (period === 'year') {
      void this.refresh(key, range, period).catch(() => undefined);
      return { status: 'loading', message: 'Đang tổng hợp báo cáo năm từ HIS' };
    }
    return this.waitForSnapshot(this.refresh(key, range, period), period);
  }

  private async waitForSnapshot(task: Promise<unknown>, period: string) {
    const loading = { status: 'loading', message: 'Đang tổng hợp số liệu từ HIS' };
    if (period === 'year') return loading;
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      return await Promise.race([task, new Promise<typeof loading>(resolve => { timer = setTimeout(() => resolve(loading), 800); })]);
    } finally { clearTimeout(timer); }
  }

  async changes(period: string | undefined, date: string | undefined, since: string, signal?: AbortSignal) {
    if (this.listeners >= 64) throw new ServiceUnavailableException({ code: 'HIS_BUSY', message: 'Too many live report connections' });
    this.listeners++;
    try {
      let latest = await this.overview(period, date, true) as { status: string; revision?: string };
      const deadline = Date.now() + 18000;
      while (!signal?.aborted && latest.status === 'connected' && latest.revision === since && Date.now() < deadline) {
        await new Promise<void>(resolve => {
          const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', done); resolve(); };
          const timer = setTimeout(done, 250);
          signal?.addEventListener('abort', done, { once: true });
        });
        if (signal?.aborted) break;
        let timer: ReturnType<typeof setTimeout> | undefined;
        try {
          latest = await Promise.race([
            this.overview(period, date, true) as Promise<typeof latest>,
            new Promise<typeof latest>(resolve => { timer = setTimeout(() => resolve(latest), Math.max(0, deadline - Date.now())); }),
          ]);
        } finally { clearTimeout(timer); }
      }
      return latest;
    } finally { this.listeners--; }
  }

  private refresh(key: string, range: ReturnType<typeof reportRange>, period: string) {
    const started = Date.now();
    const task = this.load(range, period).then(data => {
      if (!this.cache.has(key) && this.cache.size >= 8) this.cache.delete(this.cache.keys().next().value!);
      const revision = createHash('sha256').update(JSON.stringify(data, (key, value) => ['asOf', 'generatedAt', 'cacheSeconds'].includes(key) ? undefined : value)).digest('hex');
      const snapshot = { ...data, revision };
      const duration = Date.now() - started;
      const interval = Math.max(period === 'year' ? 30000 : 1000, duration * 2);
      this.failures.delete(key);
      this.cache.set(key, { data: snapshot, expires: Date.now() + Math.max(60000, interval + duration * 2), nextRefresh: Date.now() + interval }); return snapshot;
    }).catch(error => {
      if (this.failures.size >= 8) this.failures.delete(this.failures.keys().next().value!);
      if (period === 'year') this.failures.set(key, { until: Date.now() + 10000, error });
      throw error;
    }).finally(() => this.pending.delete(key));
    this.pending.set(key, task);
    return task;
  }

  private async load(range: ReturnType<typeof reportRange>, period: string) {
    let reportPool: sql.ConnectionPool | null = null;
    try {
      const reportDate = range.start.toISOString().slice(0, 10);
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
      // Dashboard_Core holds the live dashboard only, never historical periods.
      const useFpt = this.config.get('HIS_REPORT_FPT_ENABLED') === 'true' && period === 'day' && reportDate === today;
      const pool = reportPool = await this.connection();
      // Historical ranges scan more rows; allow bounded parallel plans while keeping live daily reads serial.
      const maxDop = period === 'day' ? 1 : 2;
      const reportSql = HOSPITAL_REPORT_SQL + HOSPITAL_OPERATIONAL_SQL + HOSPITAL_CLS_SQL + HOSPITAL_PHARMACY_SQL;
      let sets: sql.IRecordSet<AggregateRow>[];
      if (period === 'day') {
        const query = reportSql.replace('SET LOCK_TIMEOUT 2000;', 'SET LOCK_TIMEOUT 5000;') + (useFpt ? FPT_DASHBOARD_SQL : '');
        const result = await pool.request().input('StartDate', sql.DateTime2, range.start).input('EndDate', sql.DateTime2, range.end).query(query);
        sets = result.recordsets as sql.IRecordSet<AggregateRow>[];
      } else {
        // One server clock and bounded pool concurrency for all sections of this snapshot.
        const clock = await pool.request().input('EndDate', sql.DateTime2, range.end).query('SELECT CONVERT(varchar(23),CASE WHEN @EndDate>SYSDATETIME() THEN SYSDATETIME() ELSE @EndDate END,126) AS snapshot;');
        const timestamp = String(clock.recordset[0]?.snapshot);
        if (!/^\d{4}-\d{2}-\d{2}T/.test(timestamp)) throw new Error('Invalid source clock');
        const snapshot = new Date(timestamp + 'Z');
        if (!Number.isFinite(snapshot.getTime())) throw new Error('Invalid source clock');
        const declaration = 'SET LOCK_TIMEOUT 2000; DECLARE @AsOf datetime2=@Snapshot;\n';
        const clinical = HOSPITAL_REPORT_SQL.replace(/DECLARE @AsOf datetime2 = [^;]+;/, 'DECLARE @AsOf datetime2=@Snapshot;');
        const batches = [clinical, declaration + HOSPITAL_HISTORICAL_OPERATIONAL_SQL, declaration + HOSPITAL_HISTORICAL_CLS_SQL, declaration + HOSPITAL_PHARMACY_SQL];
        const completed = await Promise.allSettled(batches.map(query => pool.request()
          .input('StartDate', sql.DateTime2, range.start).input('EndDate', sql.DateTime2, range.end)
          .input('Snapshot', sql.DateTime2, snapshot)
          .query(query.replace(/OPTION\(MAXDOP 1\)/g, 'OPTION(MAXDOP ' + maxDop + ')'))));
        const failed = completed.find(result => result.status === 'rejected');
        if (failed?.status === 'rejected') throw failed.reason;
        sets = completed.flatMap(result => result.status === 'fulfilled' ? result.value.recordsets as sql.IRecordSet<AggregateRow>[] : []);
      }
      if (!Array.isArray(sets) || sets.length !== (useFpt ? 11 : 10) || sets.some(rows => rows.length > 50000) || sets[5].length !== 1 || sets[7].length > 50000) throw new Error('Unexpected aggregate shape');
      const fptSummary = useFpt ? fptDashboardSummary(sets[10] as unknown as { name: string; value: string }[], reportDate) : undefined;
      const asOf = String((sets[4][0] as unknown as { asOf: string }).asOf);
      if (!/^\d{4}-\d{2}-\d{2}T/.test(asOf)) throw new Error('Invalid source snapshot');
      const report = aggregateHospitalReport(sets, range, asOf);
      const operations = operationalMetrics(sets[5][0] as unknown as BedSnapshot, sets[6] as unknown as CashRow[]);
      const cls = aggregateClsReport(sets[7] as unknown as ClsAggregateRow[], range, asOf);
      const pharmacy = aggregatePharmacyReport(sets[8] as unknown as PharmacyAggregateRow[], sets[9] as unknown as PharmacyAggregateRow[], range, asOf);
      report.metrics.bedOccupancy = operations.bedOccupancy;
      report.metrics.revenue = operations.revenue;
      if (fptSummary) {
        if (fptSummary.emergency > fptSummary.visits) throw new Error('Invalid FPT visit breakdown');
        report.breakdown = {
          routine: fptSummary.visits - fptSummary.emergency,
          emergency: fptSummary.emergency,
        };
      }
      for (const row of report.departments) row.revenue = operations.revenue == null ? null : 0;
      for (const row of operations.departments) {
        let department = report.departments.find(d => d.id === row.id);
        if (!department) { department = { id: row.id, name: row.name?.trim() || 'Chưa xác định khoa/phòng', visits: 0, admissions: 0, discharges: 0, currentInpatients: 0, revenue: null }; report.departments.push(department); }
        department.revenue = operations.revenue == null ? null : row.revenue;
      }
      return { status: 'connected', period, start: range.start.toISOString().slice(0, 10), endExclusive: range.end.toISOString().slice(0, 10), asOf, generatedAt: new Date().toISOString(), cacheSeconds: 60,
        ...report, ...(fptSummary ? { fptSummary } : {}), bedSnapshot: operations.bedSnapshot, cash: operations.cash, cls, pharmacy,
        unavailable: { ...(operations.bedOccupancy == null ? { bedOccupancy: 'Không có giường hoạt động hoặc trạng thái giường chưa đầy đủ' } : {}), ...(operations.revenue == null ? { revenue: 'Có chứng từ thiếu dữ liệu tiền, ngày hoàn hoặc dùng ngoại tệ chưa quy đổi' } : {}) },
      };
    } catch (error) {
      if (error instanceof ServiceUnavailableException) throw error;
      const diagnostic = error instanceof Error ? error as Error & { code?: string; number?: number; state?: number; lineNumber?: number } : null;
      if (diagnostic?.code === 'ECONNCLOSED' && reportPool) this.invalidateConnection(reportPool);
      const details = diagnostic
        ? [diagnostic.name, diagnostic.code && `code=${diagnostic.code}`, diagnostic.number && `number=${diagnostic.number}`, diagnostic.state && `state=${diagnostic.state}`, diagnostic.lineNumber && `line=${diagnostic.lineNumber}`].filter(Boolean).join(' ')
        : `type=${typeof error}`;
      this.logger.error(`Hospital report ${period} query failed (${details})`);
      throw new ServiceUnavailableException({ code: 'HIS_QUERY_FAILED', message: 'Không lấy được số liệu SQL. Kiểm tra kết nối, quyền đọc hoặc thời gian truy vấn tại backend.' });
    }
  }
  async onModuleDestroy() { await this.pool?.close(); this.pool = null; this.connecting = null; }
}
