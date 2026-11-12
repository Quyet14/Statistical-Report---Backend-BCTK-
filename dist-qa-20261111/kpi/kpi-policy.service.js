"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.KpiPolicyService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const work_policy_1 = require("../work/work-policy");
const report_period_1 = require("../reports/report-period");
const kpi_policy_1 = require("./kpi-policy");
const samePosition = (a, b) => a.normalize('NFC').trim().toLocaleLowerCase('vi') ===
    b.normalize('NFC').trim().toLocaleLowerCase('vi');
const decode = (value) => typeof value === 'string' ? JSON.parse(value) : value;
let KpiPolicyService = class KpiPolicyService {
    db;
    constructor(db) {
        this.db = db;
    }
    enabled() {
        return process.env.KPI_POLICIES_ENABLED === 'true';
    }
    ready() {
        if (!this.enabled())
            throw new common_1.ServiceUnavailableException('Cần hoàn tất cập nhật cấu hình KPI trên máy chủ');
    }
    scope(actor, departmentId) {
        if (!['admin', 'manager'].includes(actor.role) ||
            (actor.role === 'manager' &&
                (departmentId === 0 || actor.departmentId !== departmentId)))
            throw new common_1.ForbiddenException('Chỉ cấu hình KPI trong phạm vi quản lý');
    }
    async list(actor) {
        this.ready();
        if (!['admin', 'manager'].includes(actor.role))
            throw new common_1.ForbiddenException();
        const all = actor.role === 'admin';
        const departments = await this.db.query('SELECT id,name FROM departments' +
            (all ? '' : ' WHERE id=?') +
            ' ORDER BY name', all ? [] : [actor.departmentId ?? -1]);
        const policies = await this.db.query("SELECT p.*,DATE_FORMAT(p.effectiveFrom,'%Y-%m-%d') effectiveFrom FROM kpi_policies p" +
            (all ? '' : ' WHERE p.departmentId IN(0,?)') +
            ' ORDER BY p.id DESC LIMIT 500', all ? [] : [actor.departmentId ?? -1]);
        const people = await this.db.query("SELECT u.id,u.name,u.role,u.departmentId,a.position FROM users u LEFT JOIN kpi_assignments a ON a.userId=u.id WHERE u.isActive=true AND u.role NOT IN ('admin','viewer')" +
            (all ? '' : ' AND u.departmentId=?') +
            ' ORDER BY u.name', all ? [] : [actor.departmentId ?? -1]);
        return {
            departments,
            people,
            policies: policies.map((p) => ({
                ...p,
                version: p.id,
                config: decode(p.config),
            })),
        };
    }
    async save(actor, dto) {
        this.ready();
        this.scope(actor, dto.departmentId);
        (0, kpi_policy_1.validateKpiPolicy)(dto.config);
        const day = (0, work_policy_1.validDay)(dto.effectiveFrom);
        if (day < (0, work_policy_1.vietnamDay)())
            throw new common_1.BadRequestException('Không áp dụng công thức mới ngược về quá khứ');
        const position = dto.position.trim() || '*';
        if (position.length > 100 || !dto.title.trim())
            throw new common_1.BadRequestException('Tên cấu hình/vị trí không hợp lệ');
        return this.db.transaction(async (db) => {
            if (dto.departmentId) {
                const rows = await db.query('SELECT id FROM departments WHERE id=? FOR UPDATE', [dto.departmentId]);
                if (!rows.length)
                    throw new common_1.BadRequestException('Khoa/phòng không tồn tại');
            }
            const result = await db.query('INSERT INTO kpi_policies(title,departmentId,position,periodType,effectiveFrom,config,createdById) VALUES(?,?,?,?,?,?,?)', [
                dto.title.trim(),
                dto.departmentId,
                position,
                dto.periodType,
                day,
                JSON.stringify(dto.config),
                actor.id,
            ]);
            await db.query('INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,afterData) VALUES(?,?,?,?,?,?,?,?)', [
                actor.id,
                actor.name ?? 'Tài khoản ' + actor.id,
                dto.departmentId || null,
                'kpi_policy',
                result.insertId,
                'kpi.policy.create',
                dto.title.trim(),
                JSON.stringify(dto),
            ]);
            return { id: Number(result.insertId), version: Number(result.insertId) };
        });
    }
    async assign(actor, userId, position) {
        this.ready();
        return this.db.transaction(async (db) => {
            const [user] = await db.query('SELECT id,departmentId,role FROM users WHERE id=? FOR UPDATE', [userId]);
            if (!user)
                throw new common_1.BadRequestException('Nhân sự không tồn tại');
            this.scope(actor, user.departmentId ?? 0);
            if (['admin', 'viewer'].includes(user.role))
                throw new common_1.BadRequestException('Chỉ gán vị trí KPI cho nhân sự nghiệp vụ');
            const next = position.trim();
            const [before] = await db.query('SELECT position FROM kpi_assignments WHERE userId=?', [userId]);
            await db.query('INSERT INTO kpi_assignments(userId,position,updatedById) VALUES(?,?,?) ON DUPLICATE KEY UPDATE position=VALUES(position),updatedById=VALUES(updatedById)', [userId, next, actor.id]);
            await db.query('INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,beforeData,afterData) VALUES(?,?,?,?,?,?,?,?,?)', [
                actor.id,
                actor.name ?? 'Tài khoản ' + actor.id,
                user.departmentId,
                'kpi_assignment',
                userId,
                'kpi.position.update',
                'Vị trí KPI',
                JSON.stringify(before ?? null),
                JSON.stringify({ position: next }),
            ]);
            return { userId, position: next };
        });
    }
    async load(userIds, period, date) {
        if (!this.enabled() || !userIds.length)
            return { policies: [], assignments: [], snapshots: [] };
        const bounds = (0, report_period_1.periodBounds)(period, date);
        const marks = userIds.map(() => '?').join(',');
        const [policies, assignments, snapshots] = await Promise.all([
            this.db.query("SELECT *,DATE_FORMAT(effectiveFrom,'%Y-%m-%d') effectiveFrom FROM kpi_policies WHERE periodType=? AND effectiveFrom<=? ORDER BY effectiveFrom DESC,id DESC", [period, bounds.end < (0, work_policy_1.vietnamDay)() ? bounds.end : (0, work_policy_1.vietnamDay)()]),
            this.db.query('SELECT * FROM kpi_assignments WHERE userId IN (' + marks + ')', userIds),
            this.db.query('SELECT * FROM kpi_snapshots WHERE periodType=? AND periodValue=? AND userId IN (' +
                marks +
                ')', [period, bounds.start, ...userIds]),
        ]);
        return {
            policies: policies.map((p) => ({ ...p, config: decode(p.config) })),
            assignments,
            snapshots: snapshots.map((s) => ({
                ...s,
                result: decode(s.result),
            })),
        };
    }
    score(tasks, user, settings) {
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
        const position = settings.assignments.find((a) => a.userId === user.id)?.position || '*';
        const matches = settings.policies.filter((p) => (p.departmentId === 0 || p.departmentId === user.departmentId) &&
            (p.position === '*' || samePosition(p.position, position)));
        matches.sort((a, b) => Number(b.departmentId === user.departmentId) -
            Number(a.departmentId === user.departmentId) ||
            Number(samePosition(b.position, position)) -
                Number(samePosition(a.position, position)) ||
            b.effectiveFrom.localeCompare(a.effectiveFrom) ||
            b.id - a.id);
        const policy = matches[0];
        return {
            ...(0, kpi_policy_1.calculateKpi)(tasks, policy?.config ?? kpi_policy_1.defaultPolicy),
            policyId: policy?.id ?? null,
            policyVersion: policy?.id ?? 0,
            policyTitle: policy?.title ?? 'Tỷ lệ hoàn thành',
            position,
            frozen: false,
        };
    }
    async history(userId) {
        this.ready();
        const rows = await this.db.query("SELECT id,periodType,DATE_FORMAT(periodValue,'%Y-%m-%d') periodValue,result,createdAt FROM kpi_snapshots WHERE userId=? ORDER BY periodValue DESC,id DESC LIMIT 120", [userId]);
        return rows.map((r) => ({ ...r, result: decode(r.result) }));
    }
    async freeze(actor, period, date, rows) {
        this.ready();
        if (actor.role !== 'admin')
            throw new common_1.ForbiddenException();
        const bounds = (0, report_period_1.periodBounds)(period, date);
        if (bounds.end >= (0, work_policy_1.vietnamDay)())
            throw new common_1.BadRequestException('Chỉ chốt kỳ đã kết thúc');
        if (rows.some((row) => row.provisional))
            throw new common_1.BadRequestException('Kỳ còn thiếu ngày hoàn thành để chấm đúng hạn; không thể chốt');
        return this.db.transaction(async (db) => {
            let created = 0;
            for (const row of rows) {
                const result = await db.query('INSERT IGNORE INTO kpi_snapshots(userId,departmentId,periodType,periodValue,result,createdById) VALUES(?,?,?,?,?,?)', [
                    row.userId,
                    row.departmentId ?? null,
                    period,
                    bounds.start,
                    JSON.stringify(row),
                    actor.id,
                ]);
                created += Number(result.affectedRows);
            }
            await db.query('INSERT INTO audit_events(actorId,actorName,entityType,entityId,action,summary,afterData) VALUES(?,?,?,?,?,?,?)', [
                actor.id,
                actor.name ?? 'Admin',
                'kpi_snapshot',
                actor.id,
                'kpi.period.freeze',
                'Chốt kỳ KPI',
                JSON.stringify({ period, ...bounds, created }),
            ]);
            return { created, existing: rows.length - created, ...bounds };
        });
    }
};
exports.KpiPolicyService = KpiPolicyService;
exports.KpiPolicyService = KpiPolicyService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeorm_1.DataSource])
], KpiPolicyService);
//# sourceMappingURL=kpi-policy.service.js.map