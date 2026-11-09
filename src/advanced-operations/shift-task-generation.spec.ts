import { DataSource } from 'typeorm';
import type { AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import { AdvancedOperationsService } from './advanced-operations.service';

const actor: AuthenticatedUser = {
  id: 7,
  sub: 7,
  name: 'Quản lý',
  email: 'manager@example.invalid',
  role: 'manager',
  departmentId: 4,
};

const setFeatureFlags = () => {
  process.env.ADVANCED_OPERATIONS_ENABLED = 'true';
  process.env.ORGANIZATION_ENABLED = 'true';
  process.env.WORK_FOUNDATION_ENABLED = 'true';
  process.env.ADVANCED_SHIFT_TASKS_ENABLED = 'true';
};

describe('shift task generation', () => {
  const flagNames = [
    'ADVANCED_OPERATIONS_ENABLED',
    'ORGANIZATION_ENABLED',
    'WORK_FOUNDATION_ENABLED',
    'ADVANCED_SHIFT_TASKS_ENABLED',
  ] as const;
  const previous = new Map(flagNames.map((name) => [name, process.env[name]]));

  afterEach(() => {
    for (const name of flagNames) {
      const value = previous.get(name);
      if (value === undefined) delete process.env[name];
      else process.env[name] = value;
    }
  });

  it('creates one task per occurrence and does not duplicate it on repeat publication', async () => {
    setFeatureFlags();
    const startsAt = new Date(Date.now() + 2 * 86400000).toISOString();
    const endsAt = new Date(Date.parse(startsAt) + 8 * 3600000).toISOString();
    const payload = {
      shiftType: 'Ca ngày',
      startsAt,
      endsAt,
      repeat: 'none',
      handoverNotes: '',
    };
    const record = {
      id: 5,
      kind: 'shift',
      departmentId: 4,
      ownerId: 8,
      createdById: 7,
      title: 'Trực khoa',
      description: null,
      status: 'draft',
      version: 1,
      payload: JSON.stringify(payload),
    };
    let occurrence:
      | { id: number; taskId: number; status: 'active' | 'cancelled' }
      | undefined;
    let taskInsertCount = 0;

    const managerQuery = jest.fn((sql: string, values?: unknown[]) =>
      Promise.resolve().then(() => {
        if (
          sql.startsWith(
            'SELECT id FROM advanced_records WHERE id=? FOR UPDATE',
          )
        )
          return [{ id: 5 }];
        if (sql.startsWith('SELECT * FROM advanced_records'))
          return [{ ...record }];
        if (
          sql.startsWith(
            'SELECT id,departmentId,ownerId,createdById,title,payload,status FROM advanced_records',
          )
        )
          return [{ ...record }];
        if (sql.startsWith('UPDATE advanced_records SET status=?')) {
          record.status = String(values?.[0]);
          return { affectedRows: 1 };
        }
        if (
          sql.startsWith(
            "SELECT id FROM advanced_shift_occurrences WHERE recordId=? AND startsAt=? AND status='active'",
          )
        )
          return occurrence?.status === 'active' ? [{ id: occurrence.id }] : [];
        if (
          sql.startsWith(
            'SELECT id,taskId,status FROM advanced_shift_occurrences',
          )
        )
          return occurrence ? [occurrence] : [];
        if (sql.startsWith('SELECT id,isActive,departmentId FROM users'))
          return [{ id: 8, isActive: 1, departmentId: 4 }];
        if (sql.startsWith('INSERT INTO tasks(')) {
          taskInsertCount += 1;
          expect(sql).toContain('FALSE');
          expect(values).toEqual([
            'Trực khoa - ' +
              new Intl.DateTimeFormat('en-CA', {
                timeZone: 'Asia/Ho_Chi_Minh',
                year: 'numeric',
                month: '2-digit',
                day: '2-digit',
              }).format(new Date(startsAt)),
            8,
            7,
            expect.any(String),
            'medium',
          ]);
          return { insertId: 99 };
        }
        if (sql.startsWith('INSERT INTO task_operations'))
          return { affectedRows: 1 };
        if (sql.startsWith('INSERT INTO advanced_shift_occurrences')) {
          occurrence = { id: 20, taskId: 99, status: 'active' };
          return { affectedRows: 1 };
        }
        if (sql.startsWith('INSERT INTO audit_events'))
          return { affectedRows: 1 };
        throw new Error(`Unexpected SQL in test: ${sql}`);
      }),
    );
    const databaseQuery = jest.fn((sql: string) =>
      Promise.resolve().then(() => {
        if (sql.startsWith('SELECT * FROM advanced_records'))
          return [{ ...record }];
        if (
          sql.startsWith("SELECT id FROM advanced_records WHERE kind='shift'")
        )
          return [{ id: 5 }];
        throw new Error(`Unexpected database query in test: ${sql}`);
      }),
    );
    const database = {
      query: databaseQuery,
      transaction: (
        callback: (manager: { query: typeof managerQuery }) => Promise<unknown>,
      ) => callback({ query: managerQuery }),
    } as never as DataSource;
    const service = new AdvancedOperationsService(database);

    await expect(service.updateStatus(5, actor, 'published')).resolves.toEqual({
      id: 5,
      status: 'published',
      generatedTasks: 1,
    });
    await expect(service.updateStatus(5, actor, 'published')).resolves.toEqual({
      id: 5,
      status: 'published',
      generatedTasks: 0,
    });
    expect(taskInsertCount).toBe(1);
    expect(occurrence).toEqual({ id: 20, taskId: 99, status: 'active' });
  });

  it('soft-deletes only untouched future tasks when a published shift is paused', async () => {
    setFeatureFlags();
    const startsAt = new Date(Date.now() + 2 * 86400000).toISOString();
    const payload = {
      shiftType: 'Ca ngày',
      startsAt,
      endsAt: new Date(Date.parse(startsAt) + 8 * 3600000).toISOString(),
      repeat: 'none',
    };
    const record = {
      id: 5,
      kind: 'shift',
      departmentId: 4,
      ownerId: 8,
      createdById: 7,
      title: 'Trực khoa',
      description: null,
      status: 'published',
      version: 1,
      payload: JSON.stringify(payload),
    };
    const managerQuery = jest.fn((sql: string) =>
      Promise.resolve().then(() => {
        if (
          sql.startsWith(
            'SELECT id FROM advanced_records WHERE id=? FOR UPDATE',
          )
        )
          return [{ id: 5 }];
        if (sql.startsWith('SELECT * FROM advanced_records'))
          return [{ ...record }];
        if (sql.startsWith('SELECT o.id occurrenceId')) {
          expect(sql).toContain("t.status='todo'");
          expect(sql).toContain('t.progress=0');
          expect(sql).toContain('task_checklist_items');
          return [{ occurrenceId: 20, taskId: 99, title: 'Trực khoa' }];
        }
        if (sql.startsWith('UPDATE task_operations SET deletedAt=NOW()'))
          return { affectedRows: 1 };
        if (
          sql.startsWith(
            "UPDATE advanced_shift_occurrences SET status='cancelled'",
          )
        )
          return { affectedRows: 1 };
        if (sql.startsWith('UPDATE advanced_records SET status=?'))
          return { affectedRows: 1 };
        if (sql.startsWith('INSERT INTO audit_events'))
          return { affectedRows: 1 };
        throw new Error(`Unexpected SQL in test: ${sql}`);
      }),
    );
    const database = {
      query: jest.fn((sql: string) =>
        Promise.resolve().then(() => {
          if (sql.startsWith('SELECT * FROM advanced_records'))
            return [{ ...record }];
          throw new Error(`Unexpected database query in test: ${sql}`);
        }),
      ),
      transaction: (
        callback: (manager: { query: typeof managerQuery }) => Promise<unknown>,
      ) => callback({ query: managerQuery }),
    } as never as DataSource;
    const service = new AdvancedOperationsService(database);

    await expect(service.updateStatus(5, actor, 'paused')).resolves.toEqual({
      id: 5,
      status: 'paused',
      generatedTasks: 0,
    });
    expect(
      managerQuery.mock.calls.some(([sql]) =>
        sql.startsWith('UPDATE task_operations SET deletedAt=NOW()'),
      ),
    ).toBe(true);
    expect(
      managerQuery.mock.calls.some(([sql]) =>
        sql.startsWith(
          "UPDATE advanced_shift_occurrences SET status='cancelled'",
        ),
      ),
    ).toBe(true);
  });
});
