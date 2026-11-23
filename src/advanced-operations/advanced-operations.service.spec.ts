import 'reflect-metadata';
import { BadRequestException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import {
  AdvancedOperationsService,
  validateAdvancedPayload,
} from './advanced-operations.service';

describe('Advanced operations payloads and automation', () => {
  const flagNames = [
    'ADVANCED_OPERATIONS_ENABLED',
    'ORGANIZATION_ENABLED',
    'WORK_FOUNDATION_ENABLED',
  ] as const;
  const previous = new Map(flagNames.map((name) => [name, process.env[name]]));

  afterEach(() => {
    for (const name of flagNames) {
      const value = previous.get(name);
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it('validates SOP, schedule, training, inspection, OKR, rule, and survey payloads', () => {
    expect(() =>
      validateAdvancedPayload('sop', {
        content: 'Nội dung SOP đủ độ dài',
        contentEn: 'SOP content with enough detail',
      }),
    ).not.toThrow();
    expect(() =>
      validateAdvancedPayload('sop', {
        content: 'Nội dung SOP đủ độ dài',
        contentEn: 'x'.repeat(4001),
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      validateAdvancedPayload('sop', { content: 'short' }),
    ).toThrow(BadRequestException);
    expect(() =>
      validateAdvancedPayload('shift', {
        shiftType: 'Ca ngày',
        startsAt: '2026-11-02T09:00:00.000Z',
        endsAt: '2026-11-02T08:00:00.000Z',
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      validateAdvancedPayload('shift', {
        shiftType: 'Ca ngày',
        startsAt: '2026-11-02T09:00:00.000Z',
        endsAt: '2026-11-02T17:00:00.000Z',
        repeat: 'weekly',
      }),
    ).toThrow('Ca lặp cần có ngày kết thúc hợp lệ');
    expect(() =>
      validateAdvancedPayload('shift', {
        shiftType: 'Ca ngày',
        startsAt: '2026-11-02T09:00:00.000Z',
        endsAt: '2026-11-02T17:00:00.000Z',
        repeat: 'weekly',
        repeatUntil: '2026-12-31',
        relatedTaskId: 5,
      }),
    ).not.toThrow();
    expect(() =>
      validateAdvancedPayload('shift', {
        shiftType: 'Ca ngày',
        startsAt: '2026-11-02T09:00:00.000Z',
        endsAt: '2026-11-02T17:00:00.000Z',
        relatedTaskId: '5',
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      validateAdvancedPayload('training', { expiresOn: '2026-02-31' }),
    ).toThrow(BadRequestException);
    expect(() =>
      validateAdvancedPayload('inspection', { criteria: [] }),
    ).toThrow(BadRequestException);
    expect(() =>
      validateAdvancedPayload('okr', {
        quarter: '2026-Q4',
        keyResults: [{ title: 'Hoàn thành đào tạo', target: 'không phải số' }],
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      validateAdvancedPayload('automation', {
        condition: { type: 'unknown', threshold: 1 },
        action: { type: 'notify_manager' },
      }),
    ).toThrow(BadRequestException);
    expect(() =>
      validateAdvancedPayload('survey', {
        questions: [
          { id: 'q1', prompt: 'Câu một' },
          { id: 'q1', prompt: 'Câu trùng mã' },
        ],
      }),
    ).toThrow(BadRequestException);
  });

  it('keeps all advanced functions and integrations off unless each internal flag is enabled', () => {
    process.env.ADVANCED_OPERATIONS_ENABLED = 'true';
    process.env.ORGANIZATION_ENABLED = 'true';
    delete process.env.WORK_FOUNDATION_ENABLED;
    const service = new AdvancedOperationsService({} as DataSource);
    expect(service.capabilities()).toMatchObject({
      enabled: false,
      automationExecution: false,
      integrations: {
        his: false,
        sso: false,
        ldap: false,
        zalo: false,
        telegram: false,
        email: false,
        webhook: false,
        ai: false,
      },
    });
  });

  it('returns current-version acknowledgements for active non-viewers in the SOP department', async () => {
    process.env.ADVANCED_OPERATIONS_ENABLED = 'true';
    process.env.ORGANIZATION_ENABLED = 'true';
    process.env.WORK_FOUNDATION_ENABLED = 'true';
    const query = jest.fn((sql: string, values?: unknown[]) => {
      if (sql.startsWith('SELECT * FROM advanced_records'))
        return Promise.resolve([
          {
            id: 21,
            kind: 'sop',
            departmentId: 4,
            createdById: 7,
            version: 3,
            status: 'published',
            payload: JSON.stringify({ content: 'SOP nội dung đầy đủ' }),
          },
        ]);
      if (sql.startsWith('SELECT u.id userId')) {
        expect(values).toEqual([21, 3, 4, 'viewer']);
        return Promise.resolve([
          {
            userId: 7,
            name: 'Nguyễn An',
            role: 'manager',
            acknowledgedAt: '2026-11-02 09:00:00',
          },
          {
            userId: 8,
            name: 'Trần Bình',
            role: 'staff',
            acknowledgedAt: null,
          },
        ]);
      }
      return Promise.reject(new Error(`Unexpected SQL in test: ${sql}`));
    });
    const service = new AdvancedOperationsService({
      query,
    } as never as DataSource);
    const actor = {
      id: 7,
      sub: 7,
      name: 'Nguyễn An',
      email: 'an@example.invalid',
      role: 'manager' as const,
      departmentId: 4,
    };

    await expect(service.acknowledgements(21, actor)).resolves.toEqual({
      recordId: 21,
      version: 3,
      users: [
        {
          userId: 7,
          name: 'Nguyễn An',
          role: 'manager',
          acknowledgedAt: '2026-11-02 09:00:00',
        },
        {
          userId: 8,
          name: 'Trần Bình',
          role: 'staff',
          acknowledgedAt: null,
        },
      ],
    });
  });

  it('does not disclose SOP acknowledgements to a manager who did not create the SOP', async () => {
    process.env.ADVANCED_OPERATIONS_ENABLED = 'true';
    process.env.ORGANIZATION_ENABLED = 'true';
    process.env.WORK_FOUNDATION_ENABLED = 'true';
    const query = jest.fn(() =>
      Promise.resolve([
        {
          id: 21,
          kind: 'sop',
          departmentId: 4,
          createdById: 9,
          version: 1,
          payload: JSON.stringify({ content: 'SOP nội dung đầy đủ' }),
        },
      ]),
    );
    const service = new AdvancedOperationsService({
      query,
    } as never as DataSource);
    const actor = {
      id: 7,
      sub: 7,
      name: 'Nguyễn An',
      email: 'an@example.invalid',
      role: 'manager' as const,
      departmentId: 4,
    };

    await expect(service.acknowledgements(21, actor)).rejects.toThrow(
      'Chỉ admin hoặc người tạo SOP được xem trạng thái xác nhận',
    );
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('rejects a shift reference to a task outside the department or in the trash', async () => {
    process.env.ADVANCED_OPERATIONS_ENABLED = 'true';
    process.env.ORGANIZATION_ENABLED = 'true';
    process.env.WORK_FOUNDATION_ENABLED = 'true';
    const query = jest.fn((sql: string) => {
      if (sql.startsWith('SELECT id,departmentId,isActive FROM users'))
        return Promise.resolve([{ id: 8, departmentId: 4, isActive: 1 }]);
      if (sql.startsWith('SELECT t.id FROM tasks'))
        return Promise.resolve([]);
      return Promise.reject(new Error(`Unexpected SQL in test: ${sql}`));
    });
    const service = new AdvancedOperationsService({
      transaction: (
        callback: (manager: { query: typeof query }) => Promise<unknown>,
      ) => callback({ query }),
    } as never as DataSource);
    const actor = {
      id: 7,
      sub: 7,
      name: 'Nguyễn An',
      email: 'an@example.invalid',
      role: 'manager' as const,
      departmentId: 4,
    };

    await expect(
      service.save(undefined, actor, {
        kind: 'shift',
        departmentId: 4,
        ownerId: 8,
        title: 'Ca ngày',
        payload: {
          shiftType: 'Ca ngày',
          startsAt: '2026-11-02T09:00:00.000Z',
          endsAt: '2026-11-02T17:00:00.000Z',
          relatedTaskId: 5,
        },
      }),
    ).rejects.toThrow(
      'Công việc liên kết phải còn hoạt động và thuộc cùng khoa/phòng',
    );
    expect(query).toHaveBeenCalledTimes(2);
  });

  it('notifies department managers in-app once per overdue task after a published threshold rule', async () => {
    process.env.ADVANCED_OPERATIONS_ENABLED = 'true';
    process.env.ORGANIZATION_ENABLED = 'true';
    process.env.WORK_FOUNDATION_ENABLED = 'true';
    const notificationParams: unknown[][] = [];
    const runHistory: unknown[][] = [];
    const query = jest.fn(async (sql: string, values?: unknown[]) => {
      if (sql.includes("kind='automation'"))
        return [
          {
            id: 8,
            departmentId: 4,
            title: 'Cảnh báo quá hạn',
            payload: JSON.stringify({
              condition: { type: 'overdue_task_count', threshold: 2 },
              action: { type: 'notify_manager' },
            }),
          },
        ];
      if (sql.includes('SELECT t.id,t.title FROM tasks'))
        return [
          { id: 11, title: 'Kiểm tra thiết bị' },
          { id: 12, title: 'Hoàn thiện biên bản' },
        ];
      if (sql.includes("role='manager'"))
        return [{ id: 3 }];
      if (sql.startsWith('INSERT IGNORE INTO notifications')) {
        notificationParams.push(values ?? []);
        return { affectedRows: 1 };
      }
      if (sql.startsWith('INSERT INTO advanced_automation_runs')) {
        runHistory.push(values ?? []);
        return { affectedRows: 1 };
      }
      throw new Error(`Unexpected SQL in test: ${sql}`);
    });
    const service = new AdvancedOperationsService({
      query,
    } as never as DataSource);

    await expect(service.runAutomationRules()).resolves.toEqual({
      evaluated: 1,
      notified: 2,
    });
    expect(notificationParams).toHaveLength(2);
    expect(notificationParams[0].slice(0, 2)).toEqual([11, 3]);
    expect(runHistory).toHaveLength(1);
    expect(runHistory[0].slice(0, 6)).toEqual([8, 4, 'success', 2, 2, null]);
  });

  it('records automation query failures and rethrows them', async () => {
    process.env.ADVANCED_OPERATIONS_ENABLED = 'true';
    process.env.ORGANIZATION_ENABLED = 'true';
    process.env.WORK_FOUNDATION_ENABLED = 'true';
    const runHistory: unknown[][] = [];
    const databaseError = Object.assign(new Error('Database unavailable'), {
      code: 'ECONNRESET',
    });
    const query = jest.fn(async (sql: string, values?: unknown[]) => {
      if (sql.includes("kind='automation'"))
        return [
          {
            id: 8,
            departmentId: 4,
            title: 'Cảnh báo quá hạn',
            payload: JSON.stringify({
              condition: { type: 'overdue_task_count', threshold: 2 },
            }),
          },
        ];
      if (sql.includes('SELECT t.id,t.title FROM tasks'))
        throw databaseError;
      if (sql.startsWith('INSERT INTO advanced_automation_runs')) {
        runHistory.push(values ?? []);
        return { affectedRows: 1 };
      }
      throw new Error(`Unexpected SQL in test: ${sql}`);
    });
    const service = new AdvancedOperationsService({
      query,
    } as never as DataSource);

    await expect(service.runAutomationRules()).rejects.toBe(databaseError);
    expect(runHistory).toHaveLength(1);
    expect(runHistory[0].slice(0, 6)).toEqual([
      8,
      4,
      'failed',
      0,
      0,
      'ECONNRESET',
    ]);
  });

  it('returns typed automation history only to the rule creator or admin', async () => {
    process.env.ADVANCED_OPERATIONS_ENABLED = 'true';
    process.env.ORGANIZATION_ENABLED = 'true';
    process.env.WORK_FOUNDATION_ENABLED = 'true';
    const query = jest.fn(async (sql: string) => {
      if (sql.startsWith('SELECT * FROM advanced_records'))
        return [
          {
            id: 8,
            kind: 'automation',
            departmentId: 4,
            createdById: 7,
            version: 1,
            payload: JSON.stringify({ condition: { threshold: 2 } }),
          },
        ];
      if (sql.startsWith('SELECT id,ruleId,status,evaluatedTaskCount'))
        return [
          {
            id: 15,
            ruleId: 8,
            status: 'failed',
            evaluatedTaskCount: 2,
            notificationsCreated: 0,
            errorCode: 'ECONNRESET',
            startedAt: new Date('2026-11-02T09:00:00.000Z'),
            completedAt: new Date('2026-11-02T09:00:01.000Z'),
            durationMs: 1000,
          },
        ];
      throw new Error(`Unexpected SQL in test: ${sql}`);
    });
    const service = new AdvancedOperationsService({
      query,
    } as never as DataSource);
    const actor = {
      id: 7,
      sub: 7,
      name: 'Nguyễn An',
      email: 'an@example.invalid',
      role: 'manager' as const,
      departmentId: 4,
    };

    await expect(service.automationRuns(8, actor)).resolves.toEqual([
      {
        id: 15,
        ruleId: 8,
        status: 'failed',
        evaluatedTaskCount: 2,
        notificationsCreated: 0,
        errorCode: 'ECONNRESET',
        startedAt: '2026-11-02T09:00:00.000Z',
        completedAt: '2026-11-02T09:00:01.000Z',
        durationMs: 1000,
      },
    ]);
  });

  it('creates in-app expiry alerts for the employee and department managers', async () => {
    process.env.ADVANCED_OPERATIONS_ENABLED = 'true';
    process.env.ORGANIZATION_ENABLED = 'true';
    process.env.WORK_FOUNDATION_ENABLED = 'true';
    const expiresOn = new Date();
    expiresOn.setDate(expiresOn.getDate() + 14);
    const expiry = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    }).format(expiresOn);
    const alerts: unknown[][] = [];
    const query = jest.fn(async (sql: string, values?: unknown[]) => {
      if (sql.includes("kind='training'"))
        return [
          {
            id: 21,
            ownerId: 7,
            title: 'Đào tạo kiểm soát nhiễm khuẩn',
            payload: JSON.stringify({ expiresOn: expiry }),
          },
        ];
      if (sql.includes('SELECT id FROM users WHERE isActive=true')) {
        expect(values).toEqual([7, 21]);
        return [{ id: 7 }, { id: 3 }];
      }
      if (sql.startsWith('INSERT IGNORE INTO advanced_alerts')) {
        alerts.push(values ?? []);
        return { affectedRows: 1 };
      }
      throw new Error(`Unexpected SQL in test: ${sql}`);
    });
    const service = new AdvancedOperationsService({
      query,
    } as never as DataSource);

    await expect(service.generateTrainingAlerts()).resolves.toEqual({
      alerted: 2,
    });
    expect(alerts).toHaveLength(2);
    expect(alerts.map((values) => values[1])).toEqual([7, 3]);
  });
});


describe('HIS reporting capability', () => {
  it('reports complete read-only configuration without enabling workflow integration or exposing secrets', () => {
    const names = ['ENABLED', 'DRIVER', 'HOST', 'DATABASE', 'USERNAME', 'PASSWORD', 'PORT'];
    const previous = names.map(name => [name, process.env['HIS_REPORT_' + name]]);
    const service = new AdvancedOperationsService({} as DataSource);
    try {
      Object.assign(process.env, {HIS_REPORT_ENABLED:'true',HIS_REPORT_DRIVER:'mssql',HIS_REPORT_HOST:'fixture-host',HIS_REPORT_DATABASE:'fixture-db',HIS_REPORT_USERNAME:'fixture-user',HIS_REPORT_PASSWORD:'fixture-secret',HIS_REPORT_PORT:'1433'});
      expect(service.capabilities().hisReporting).toEqual({configured:true,readOnly:true});
      expect(service.capabilities().integrations.his).toBe(false);
      expect(JSON.stringify(service.capabilities())).not.toContain('fixture-');
      delete process.env.HIS_REPORT_PASSWORD;
      expect(service.capabilities().hisReporting.configured).toBe(false);
      process.env.HIS_REPORT_PASSWORD='fixture-secret';
      process.env.HIS_REPORT_ENABLED='false';
      expect(service.capabilities().hisReporting.configured).toBe(false);
      process.env.HIS_REPORT_ENABLED='true';
      process.env.HIS_REPORT_PORT='99999';
      expect(service.capabilities().hisReporting.configured).toBe(false);
    } finally {
      for (const [name,value] of previous) {
        if (value === undefined) delete process.env['HIS_REPORT_' + name];
        else process.env['HIS_REPORT_' + name]=value;
      }
    }
  });
});
