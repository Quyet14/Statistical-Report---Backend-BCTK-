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
exports.ReviewDelegationService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const work_policy_1 = require("./work-policy");
const task_dependencies_1 = require("./task-dependencies");
const review_delegation_policy_1 = require("./review-delegation-policy");
const patient_data_policy_1 = require("../common/patient-data-policy");
let ReviewDelegationService = class ReviewDelegationService {
    db;
    constructor(db) {
        this.db = db;
    }
    ready(actor) {
        if (!(0, review_delegation_policy_1.reviewDelegationEnabled)())
            throw new common_1.ServiceUnavailableException('Chức năng ủy quyền duyệt chưa được bật');
        if (!['admin', 'manager', 'leader'].includes(actor.role))
            throw new common_1.ForbiddenException('Chỉ người quản lý được ủy quyền duyệt');
    }
    async list(actor) {
        this.ready(actor);
        const items = await this.db.query("SELECT rd.id,rd.ownerId,rd.delegateId,rd.reason,rd.active,DATE_FORMAT(rd.fromDate,'%Y-%m-%d') fromDate,DATE_FORMAT(rd.toDate,'%Y-%m-%d') toDate,o.name ownerName,d.name delegateName FROM review_delegations rd LEFT JOIN users o ON o.id=rd.ownerId LEFT JOIN users d ON d.id=rd.delegateId WHERE rd.ownerId=? OR rd.delegateId=? ORDER BY rd.id DESC LIMIT 100", [actor.id, actor.id]);
        const people = await this.db.query("SELECT id,name,role FROM users WHERE isActive=true AND role IN ('admin','manager','leader') AND id<>?" +
            (actor.role === 'admin'
                ? ''
                : " AND (role='admin' OR departmentId=?)") +
            ' ORDER BY name', actor.role === 'admin'
            ? [actor.id]
            : [actor.id, actor.departmentId ?? -1]);
        return {
            items: items.map((row) => ({ ...row, active: !!row.active })),
            people,
        };
    }
    async create(dto, actor) {
        this.ready(actor);
        const from = (0, work_policy_1.validDay)(dto.fromDate), to = (0, work_policy_1.validDay)(dto.toDate);
        const days = (Date.parse(to + 'T00:00:00Z') - Date.parse(from + 'T00:00:00Z')) /
            86400000 +
            1;
        if (from < (0, work_policy_1.vietnamDay)() || days < 1 || days > 90)
            throw new common_1.BadRequestException('Ủy quyền tối đa 90 ngày, ngày bắt đầu không nằm trong quá khứ');
        const reason = String(dto.reason).trim();
        if (reason.length < 3 || reason.length > 1000)
            throw new common_1.BadRequestException('Lý do cần từ 3 đến 1000 ký tự');
        (0, patient_data_policy_1.assertOperationalText)(reason);
        return this.db.transaction(async (db) => {
            await db.query("SET time_zone='+07:00'");
            await (0, task_dependencies_1.lockDependencyGraph)(db);
            const [person] = await db.query('SELECT id,role,isActive,departmentId FROM users WHERE id=?', [dto.delegateId]);
            if (!person?.isActive ||
                !['admin', 'manager', 'leader'].includes(person.role) ||
                person.id === actor.id ||
                (actor.role !== 'admin' &&
                    person.role !== 'admin' &&
                    (actor.departmentId == null ||
                        person.departmentId !== actor.departmentId)))
                throw new common_1.BadRequestException('Người nhận ủy quyền không hợp lệ hoặc ngoài khoa');
            const overlap = await db.query('SELECT id FROM review_delegations WHERE ownerId=? AND active=true AND fromDate<=? AND toDate>=?', [actor.id, to, from]);
            if (overlap.length)
                throw new common_1.ConflictException('Đã có ủy quyền trong khoảng ngày này');
            const result = await db.query('INSERT INTO review_delegations(ownerId,delegateId,fromDate,toDate,reason,active) VALUES(?,?,?,?,?,true)', [actor.id, person.id, from, to, reason]);
            await db.query("INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,afterData) VALUES(?,?,?,'delegation',?,'delegation.create',?,?)", [
                actor.id,
                actor.name || 'Người dùng',
                actor.departmentId ?? null,
                result.insertId,
                'Ủy quyền duyệt',
                JSON.stringify({
                    delegateId: person.id,
                    fromDate: from,
                    toDate: to,
                    reason,
                }),
            ]);
            return { id: Number(result.insertId) };
        });
    }
    async revoke(id, actor) {
        this.ready(actor);
        return this.db.transaction(async (db) => {
            await db.query("SET time_zone='+07:00'");
            await (0, task_dependencies_1.lockDependencyGraph)(db);
            const [row] = await db.query('SELECT * FROM review_delegations WHERE id=? AND ownerId=? FOR UPDATE', [id, actor.id]);
            if (!row)
                throw new common_1.NotFoundException('Không tìm thấy ủy quyền của bạn');
            await db.query('UPDATE review_delegations SET active=false WHERE id=?', [
                id,
            ]);
            await db.query("INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,beforeData,afterData) VALUES(?,?,?,'delegation',?,'delegation.revoke',?,?,?)", [
                actor.id,
                actor.name || 'Người dùng',
                actor.departmentId ?? null,
                id,
                'Thu hồi ủy quyền duyệt',
                JSON.stringify({ active: !!row.active }),
                JSON.stringify({ active: false }),
            ]);
            return { revoked: true };
        });
    }
};
exports.ReviewDelegationService = ReviewDelegationService;
exports.ReviewDelegationService = ReviewDelegationService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeorm_1.DataSource])
], ReviewDelegationService);
//# sourceMappingURL=review-delegation.service.js.map