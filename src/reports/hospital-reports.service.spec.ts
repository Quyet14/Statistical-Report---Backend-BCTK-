import { ConfigService } from '@nestjs/config';
import * as sql from 'mssql';
import { HospitalReportsService } from './hospital-reports.service';
jest.mock('mssql', () => ({ ConnectionPool: jest.fn(), DateTime2: 'datetime2' }));
describe('hospital report source lifecycle', () => {
  const env = { HIS_REPORT_ENABLED: 'true', HIS_REPORT_DRIVER: 'mssql', HIS_REPORT_HOST: 'source.test', HIS_REPORT_DATABASE: 'reporting', HIS_REPORT_USERNAME: 'reader', HIS_REPORT_PASSWORD: 'private-secret' };
  const data = { recordsets: [[], [], [], [], [{ asOf: '2026-11-19T10:00:00' }], [{ active: 100, occupied: 60, unknown: 0, asOf: '2026-11-19T10:00:00' }], [], [{ day: '2026-11-19', serviceType: 'Cận Lâm Sàng', serviceGroup: 'Xét nghiệm', requested: 5, performed: 3, waiting: 2 }]] };
  function setup(values: Record<string, string> = env) {
    const request = { input: jest.fn().mockReturnThis(), query: jest.fn().mockResolvedValue(data) };
    const pool = { on: jest.fn(), close: jest.fn().mockResolvedValue(undefined), connect: jest.fn(), request: jest.fn().mockReturnValue(request) };
    pool.connect.mockResolvedValue(pool);
    (sql.ConnectionPool as unknown as jest.Mock).mockImplementation(() => pool);
    return { service: new HospitalReportsService(new ConfigService(values)), request, pool };
  }
  beforeEach(() => jest.clearAllMocks());

  it('reads FPT live totals only for today and does not relabel net cash as FPT revenue', async () => {
    const today = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const {service,request}=setup({...env,HIS_REPORT_FPT_ENABLED:'true'});
    const records=data.recordsets.map((rows,index)=>index===7 ? [{...rows[0],day:today}] : index===4 ? [{asOf:today+'T10:00:00'}] : rows);
    const reference=[{name:'KHAMBENH',value:'1756'},{name:'CAPCUU',value:'21'},{name:'NAMVIEN',value:'825'},{name:'DOANHTHU',value:'202411481'}];
    request.query.mockResolvedValueOnce({recordsets:[...records,reference]});
    expect(await service.overview('day',today)).toMatchObject({fptSummary:{visits:1756,emergency:21,inpatients:825,revenue:202411481},metrics:{revenue:0}});
    expect(request.query.mock.calls[0][0]).toContain('Dashboard_Core.dbo.BOARDOFMANAGER_DATA');
    request.query.mockResolvedValue(data);
    expect(await service.overview('month','2026-11-19')).not.toHaveProperty('fptSummary');
    expect(request.query.mock.calls[1][0]).not.toContain('Dashboard_Core');
    await service.onModuleDestroy();
  });
  it('does not silently substitute a different total when configured FPT rows are missing', async () => {
    const today = new Intl.DateTimeFormat('en-CA', {timeZone:'Asia/Ho_Chi_Minh',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const {service,request}=setup({...env,HIS_REPORT_FPT_ENABLED:'true'});
    request.query.mockResolvedValue({recordsets:[...data.recordsets,[]]});
    await expect(service.overview('day',today)).rejects.toMatchObject({response:{code:'HIS_QUERY_FAILED'}});
    await service.onModuleDestroy();
  });

  it('disabled configuration does not open a connection', async () => {
    const { service } = setup({ ...env, HIS_REPORT_ENABLED: 'false' });
    expect(await service.overview('month', '2026-11-19')).toHaveProperty('status', 'disabled');
    expect(sql.ConnectionPool).not.toHaveBeenCalled();
  });
  it('coalesces requests and caches only the same normalized range', async () => {
    const { service, request, pool } = setup();
    const [first, second] = await Promise.all([service.overview('month', '2026-11-19'), service.overview('month', '2026-11-20')]);
    expect(first).toBe(second);
    expect(first).toMatchObject({ cls: { requested: 5, performed: 3, waiting: 2 } });
    expect(await service.overview('month', '2026-11-21')).toBe(first);
    expect(request.query).toHaveBeenCalledTimes(1);
    await service.overview('day', '2026-11-19');
    expect(request.query).toHaveBeenCalledTimes(2);
    expect(request.input).toHaveBeenCalledWith('StartDate', sql.DateTime2, new Date('2026-11-19T00:00:00Z'));
    await service.onModuleDestroy(); expect(pool.close).toHaveBeenCalled();
  });
  it('returns a sanitized error, does not cache failures and can recover', async () => {
    const { service, request } = setup();
    request.query.mockRejectedValueOnce(new Error('private-secret connection config'));
    await expect(service.overview('day', '2026-11-19')).rejects.toMatchObject({ response: { code: 'HIS_QUERY_FAILED' } });
    await expect(service.overview('day', '2026-11-19')).resolves.toHaveProperty('status', 'connected');
    expect(request.query).toHaveBeenCalledTimes(2);
  });
  it('serves a valid snapshot immediately while one background refresh runs', async () => {
    const clock = jest.spyOn(Date, 'now');
    let resolve!: (value: typeof data) => void;
    try {
      clock.mockReturnValue(1000);
      const { service, request } = setup();
      const first = await service.overview('month', '2026-11-19');
      request.query.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
      clock.mockReturnValue(5900);
      expect(await service.overview('month', '2026-11-19')).toBe(first);
      expect(request.query).toHaveBeenCalledTimes(1);
      clock.mockReturnValue(6100);
      expect(await service.overview('month', '2026-11-19')).toBe(first);
      expect(await service.overview('month', '2026-11-19')).toBe(first);
      await Promise.resolve();
      expect(request.query).toHaveBeenCalledTimes(2);
      resolve(data);
      await (service as unknown as { pending: Map<string, Promise<unknown>> }).pending.values().next().value;
      expect(await service.overview('month', '2026-11-19')).not.toBe(first);
      await service.onModuleDestroy();
    } finally { clock.mockRestore(); }
  });
  it('rejects bad input and missing credentials before running a query', async () => {
    const { service, request } = setup({ ...env, HIS_REPORT_PASSWORD: '' });
    await expect(service.overview('day', '2026-02-30')).rejects.toHaveProperty('status', 400);
    await expect(service.overview('year', '2100-01-01')).rejects.toHaveProperty('status', 400);
    await expect(service.overview('day', '2026-11-19')).rejects.toMatchObject({ response: { code: 'HIS_NOT_CONFIGURED' } });
    expect(request.query).not.toHaveBeenCalled();
  });
  it('shares live source checks and delivers changed aggregates without waiting for the heartbeat', async () => {
    jest.useFakeTimers();
    try {
      const { service, request } = setup();
      const first = await service.overview('day', '2026-11-19') as { revision: string };
      const abort = new AbortController();
      const one = service.changes('day', '2026-11-19', first.revision, abort.signal);
      const two = service.changes('day', '2026-11-19', first.revision, abort.signal);
      let delivered = false; void one.then(() => { delivered = true; });
      await jest.advanceTimersByTimeAsync(1500);
      expect(delivered).toBe(false);
      expect(request.query).toHaveBeenCalledTimes(2);
      request.query.mockResolvedValue({ recordsets: data.recordsets.map((rows, index) => index === 7 ? [{ ...rows[0], requested: 6 }] : rows) });
      await jest.advanceTimersByTimeAsync(1250);
      const [a, b] = await Promise.all([one, two]);
      expect(a).toBe(b);
      expect(a.revision).not.toBe(first.revision);
      expect(a).toMatchObject({ cls: { requested: 6 } });
      expect(request.query).toHaveBeenCalledTimes(3);
      await service.onModuleDestroy();
    } finally { jest.useRealTimers(); }
  });
  it('releases a disconnected live waiter and returns immediately for a different revision', async () => {
    jest.useFakeTimers();
    try {
      const { service } = setup();
      const first = await service.overview('day', '2026-11-19') as { revision: string };
      expect(await service.changes('day', '2026-11-19', '0'.repeat(64))).toBe(first);
      const abort = new AbortController();
      const waiting = service.changes('day', '2026-11-19', first.revision, abort.signal);
      await Promise.resolve(); abort.abort();
      expect(await waiting).toBe(first);
      expect((service as unknown as { listeners: number }).listeners).toBe(0);
      await service.onModuleDestroy();
    } finally { jest.useRealTimers(); }
  });

  it('starts one long annual job without holding HTTP requests and publishes its completed snapshot', async () => {
    const { service, request } = setup();
    let resolve!: (value: typeof data) => void;
    request.query.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
    expect(await service.overview('year', '2026-11-19')).toHaveProperty('status', 'loading');
    expect(await service.overview('year', '2026-11-20')).toHaveProperty('status', 'loading');
    await Promise.resolve();
    expect(request.query).toHaveBeenCalledTimes(1);
    const job = (service as unknown as { pending: Map<string, Promise<unknown>> }).pending.values().next().value;
    resolve(data); await job;
    expect(await service.overview('year', '2026-11-19')).toHaveProperty('status', 'connected');
    expect(request.query).toHaveBeenCalledTimes(1);
    await service.onModuleDestroy();
  });

  it('keeps a slow daily query in one background job and returns a loading state within the HTTP budget', async () => {
    jest.useFakeTimers();
    try {
      const { service, request } = setup();
      let resolve!: (value: typeof data) => void;
      request.query.mockImplementationOnce(() => new Promise(done => { resolve = done; }));
      const first = service.overview('day', '2026-11-19');
      await jest.advanceTimersByTimeAsync(801);
      expect(await first).toHaveProperty('status', 'loading');
      const second = service.overview('day', '2026-11-19');
      await jest.advanceTimersByTimeAsync(801);
      expect(await second).toHaveProperty('status', 'loading');
      expect(request.query).toHaveBeenCalledTimes(1);
      const job = (service as unknown as { pending: Map<string, Promise<unknown>> }).pending.values().next().value;
      resolve(data); await job;
      expect(await service.overview('day', '2026-11-19')).toHaveProperty('status', 'connected');
      await service.onModuleDestroy();
    } finally { jest.useRealTimers(); }
  });

});
