import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { WorkActor, validDay, vietnamDay } from '../work/work-policy';
import { periodBounds } from '../reports/report-period';
import {
  calculateKpi,
  defaultPolicy,
  KpiPolicyConfig,
  validateKpiPolicy,
} from './kpi-policy';
const samePosition = (a: string, b: string) =>
  a.normalize('NFC').trim().toLocaleLowerCase('vi') ===
  b.normalize('NFC').trim().toLocaleLowerCase('vi');
const decode = (value: any) =>
  typeof value === 'string' ? JSON.parse(value) : value;
@Injectable()
export class KpiPolicyService {
  constructor(private readonly db: DataSource) {}
  enabled() {
    return process.env.KPI_POLICIES_ENABLED === 'true';
  }
  private ready() {
    if (!this.enabled())
      throw new ServiceUnavailableException(
        'Cần hoàn tất cập nhật cấu hình KPI trên máy chủ',
      );
  }
  private scope(actor: WorkActor, departmentId: number) {
    if (
      !['admin', 'manager'].includes(actor.role) ||
      (actor.role === 'manager' &&
        (departmentId === 0 || actor.departmentId !== departmentId))
    )
      throw new ForbiddenException('Chỉ cấu hình KPI trong phạm vi quản lý');
  }
  async list(actor: WorkActor) {
    this.ready();
    if (!['admin', 'manager'].includes(actor.role))
      throw new ForbiddenException();
    const all = actor.role === 'admin';
    const departments = await this.db.query(
      'SELECT id,name FROM departments' +
        (all ? '' : ' WHERE id=?') +
        ' ORDER BY name',
      all ? [] : [actor.departmentId ?? -1],
    );
    const policies = await this.db.query(
      "SELECT p.*,DATE_FORMAT(p.effectiveFrom,'%Y-%m-%d') effectiveFrom FROM kpi_policies p" +
        (all ? '' : ' WHERE p.departmentId IN(0,?)') +
        ' ORDER BY p.id DESC LIMIT 500',
      all ? [] : [actor.departmentId ?? -1],
    );
    const people = await this.db.query(
      "SELECT u.id,u.name,u.role,u.departmentId,a.position FROM users u LEFT JOIN kpi_assignments a ON a.userId=u.id WHERE u.isActive=true AND u.role NOT IN ('admin','viewer')" +
        (all ? '' : ' AND u.departmentId=?') +
        ' ORDER BY u.name',
      all ? [] : [actor.departmentId ?? -1],
    );
    return {
      departments,
      people,
      policies: policies.map((p: any) => ({
        ...p,
        version: p.id,
        config: decode(p.config),
      })),
    };
  }
  async save(
    actor: WorkActor,
    dto: {
      title: string;
      departmentId: number;
      position: string;
      periodType: 'week' | 'month' | 'quarter' | 'year';
      effectiveFrom: string;
      config: KpiPolicyConfig;
    },
  ) {
    this.ready();
    this.scope(actor, dto.departmentId);
    validateKpiPolicy(dto.config);
    const day = validDay(dto.effectiveFrom);
    if (day < vietnamDay())
      throw new BadRequestException(
        'Không áp dụng công thức mới ngược về quá khứ',
      );
    const position = dto.position.trim() || '*';
    if (position.length > 100 || !dto.title.trim())
      throw new BadRequestException('Tên cấu hình/vị trí không hợp lệ');
    return this.db.transaction(async (db) => {
      if (dto.departmentId) {
        const rows = await db.query(
          'SELECT id FROM departments WHERE id=? FOR UPDATE',
          [dto.departmentId],
        );
        if (!rows.length)
          throw new BadRequestException('Khoa/phòng không tồn tại');
      }
      const result = await db.query(
        'INSERT INTO kpi_policies(title,departmentId,position,periodType,effectiveFrom,config,createdById) VALUES(?,?,?,?,?,?,?)',
        [
          dto.title.trim(),
          dto.departmentId,
          position,
          dto.periodType,
          day,
          JSON.stringify(dto.config),
          actor.id,
        ],
      );
      await db.query(
        'INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,afterData) VALUES(?,?,?,?,?,?,?,?)',
        [
          actor.id,
          actor.name ?? 'Tài khoản ' + actor.id,
          dto.departmentId || null,
          'kpi_policy',
          result.insertId,
          'kpi.policy.create',
          dto.title.trim(),
          JSON.stringify(dto),
        ],
      );
      return { id: Number(result.insertId), version: Number(result.insertId) };
    });
  }
  async assign(actor: WorkActor, userId: number, position: string) {
    this.ready();
    return this.db.transaction(async (db) => {
      const [user] = await db.query(
        'SELECT id,departmentId,role FROM users WHERE id=? FOR UPDATE',
        [userId],
      );
      if (!user) throw new BadRequestException('Nhân sự không tồn tại');
      this.scope(actor, user.departmentId ?? 0);
      if (['admin', 'viewer'].includes(user.role))
        throw new BadRequestException(
          'Chỉ gán vị trí KPI cho nhân sự nghiệp vụ',
        );
      const next = position.trim();
      const [before] = await db.query(
        'SELECT position FROM kpi_assignments WHERE userId=?',
        [userId],
      );
      await db.query(
        'INSERT INTO kpi_assignments(userId,position,updatedById) VALUES(?,?,?) ON DUPLICATE KEY UPDATE position=VALUES(position),updatedById=VALUES(updatedById)',
        [userId, next, actor.id],
      );
      await db.query(
        'INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,beforeData,afterData) VALUES(?,?,?,?,?,?,?,?,?)',
        [
          actor.id,
          actor.name ?? 'Tài khoản ' + actor.id,
          user.departmentId,
          'kpi_assignment',
          userId,
          'kpi.position.update',
          'Vị trí KPI',
          JSON.stringify(before ?? null),
          JSON.stringify({ position: next }),
        ],
      );
      return { userId, position: next };
    });
  }
  async load(
    userIds: number[],
    period: 'week' | 'month' | 'quarter' | 'year',
    date: string,
  ) {
    if (!this.enabled() || !userIds.length)
      return { policies: [], assignments: [], snapshots: [] };
    const bounds = periodBounds(period, date);
    const marks = userIds.map(() => '?').join(',');
    const [policies, assignments, snapshots] = await Promise.all([
      this.db.query(
        "SELECT *,DATE_FORMAT(effectiveFrom,'%Y-%m-%d') effectiveFrom FROM kpi_policies WHERE periodType=? AND effectiveFrom<=? ORDER BY effectiveFrom DESC,id DESC",
        [period, bounds.end < vietnamDay() ? bounds.end : vietnamDay()],
      ),
      this.db.query(
        'SELECT * FROM kpi_assignments WHERE userId IN (' + marks + ')',
        userIds,
      ),
      this.db.query(
        'SELECT * FROM kpi_snapshots WHERE periodType=? AND periodValue=? AND userId IN (' +
          marks +
          ')',
        [period, bounds.start, ...userIds],
      ),
    ]);
    return {
      policies: policies.map((p: any) => ({ ...p, config: decode(p.config) })),
      assignments,
      snapshots: snapshots.map((s: any) => ({
        ...s,
        result: decode(s.result),
      })),
    };
  }
  score(
    tasks: any[],
    user: { id: number; departmentId?: number },
    settings: { policies: any[]; assignments: any[]; snapshots: any[] },
  ) {
    const snapshot = settings.snapshots.find((s) => s.userId === user.id);
    if (snapshot) {
      const metrics = { ...snapshot.result };
      for (const key of [
        'userId',
        'name',
        'departmentId',
        'start',
        'end',
        'periodType',
      ])
        delete metrics[key];
      return {
        ...metrics,
        frozen: true,
        snapshotId: snapshot.id,
        frozenAt: snapshot.createdAt,
      };
    }
    const position =
      settings.assignments.find((a) => a.userId === user.id)?.position || '*';
    const matches = settings.policies.filter(
      (p) =>
        (p.departmentId === 0 || p.departmentId === user.departmentId) &&
        (p.position === '*' || samePosition(p.position, position)),
    );
    matches.sort(
      (a, b) =>
        Number(b.departmentId === user.departmentId) -
          Number(a.departmentId === user.departmentId) ||
        Number(samePosition(b.position, position)) -
          Number(samePosition(a.position, position)) ||
        b.effectiveFrom.localeCompare(a.effectiveFrom) ||
        b.id - a.id,
    );
    const policy = matches[0];
    return {
      ...calculateKpi(tasks, policy?.config ?? defaultPolicy),
      policyId: policy?.id ?? null,
      policyVersion: policy?.id ?? 0,
      policyTitle: policy?.title ?? 'Tỷ lệ hoàn thành',
      position,
      frozen: false,
    };
  }
  async history(userId: number) {
    this.ready();
    const rows = await this.db.query(
      "SELECT id,periodType,DATE_FORMAT(periodValue,'%Y-%m-%d') periodValue,result,createdAt FROM kpi_snapshots WHERE userId=? ORDER BY periodValue DESC,id DESC LIMIT 120",
      [userId],
    );
    return rows.map((r: any) => ({ ...r, result: decode(r.result) }));
  }
  async freeze(
    actor: WorkActor,
    period: 'week' | 'month' | 'quarter' | 'year',
    date: string,
    rows: any[],
  ) {
    this.ready();
    if (actor.role !== 'admin') throw new ForbiddenException();
    const bounds = periodBounds(period, date);
    if (bounds.end >= vietnamDay())
      throw new BadRequestException('Chỉ chốt kỳ đã kết thúc');
    if (rows.some((row) => row.provisional))
      throw new BadRequestException(
        'Kỳ còn thiếu ngày hoàn thành để chấm đúng hạn; không thể chốt',
      );
    return this.db.transaction(async (db) => {
      let created = 0;
      for (const row of rows) {
        const result = await db.query(
          'INSERT IGNORE INTO kpi_snapshots(userId,departmentId,periodType,periodValue,result,createdById) VALUES(?,?,?,?,?,?)',
          [
            row.userId,
            row.departmentId ?? null,
            period,
            bounds.start,
            JSON.stringify(row),
            actor.id,
          ],
        );
        created += Number(result.affectedRows);
      }
      await db.query(
        'INSERT INTO audit_events(actorId,actorName,entityType,entityId,action,summary,afterData) VALUES(?,?,?,?,?,?,?)',
        [
          actor.id,
          actor.name ?? 'Admin',
          'kpi_snapshot',
          actor.id,
          'kpi.period.freeze',
          'Chốt kỳ KPI',
          JSON.stringify({ period, ...bounds, created }),
        ],
      );
      return { created, existing: rows.length - created, ...bounds };
    });
  }
}
