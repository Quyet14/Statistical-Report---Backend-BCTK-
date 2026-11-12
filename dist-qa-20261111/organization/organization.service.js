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
exports.OrganizationService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
let OrganizationService = class OrganizationService {
    db;
    constructor(db) {
        this.db = db;
    }
    ready() {
        if (process.env.ORGANIZATION_ENABLED !== 'true')
            throw new common_1.ServiceUnavailableException('Cần cập nhật cơ cấu tổ chức trước khi sử dụng');
    }
    async tree(actor) {
        this.ready();
        const all = ['admin', 'viewer'].includes(actor.role);
        if (!all && !['manager', 'leader'].includes(actor.role))
            throw new common_1.ForbiddenException();
        const departments = await this.db.query('SELECT id,name,branchId FROM departments' +
            (all ? '' : ' WHERE id=?') +
            ' ORDER BY name', all ? [] : [actor.departmentId ?? -1]);
        const ids = departments.map((d) => d.id);
        if (!ids.length)
            return { branches: [], departments: [], teams: [], people: [] };
        const marks = ids.map(() => '?').join(',');
        const teams = await this.db.query('SELECT g.*,u.name leaderName FROM organization_teams g LEFT JOIN users u ON u.id=g.leaderId WHERE g.departmentId IN (' +
            marks +
            ')' +
            (actor.role === 'leader' ? ' AND g.leaderId=? AND g.active=true' : '') +
            ' ORDER BY g.name', [...ids, ...(actor.role === 'leader' ? [actor.id] : [])]);
        const members = teams.length
            ? await this.db.query('SELECT m.*,u.name,u.role,u.departmentId,u.isActive FROM organization_members m JOIN users u ON u.id=m.userId WHERE m.teamId IN (' +
                teams.map(() => '?').join(',') +
                ')', teams.map((t) => t.id))
            : [];
        const people = await this.db.query('SELECT id,name,email,role,departmentId,isActive FROM users WHERE departmentId IN (' +
            marks +
            ')' +
            (actor.role === 'leader'
                ? ' AND (id=? OR id IN (SELECT m.userId FROM organization_members m JOIN organization_teams g ON g.id=m.teamId WHERE g.leaderId=? AND g.active=true AND g.departmentId=users.departmentId))'
                : '') +
            ' ORDER BY name', [...ids, ...(actor.role === 'leader' ? [actor.id, actor.id] : [])]);
        const branches = await this.db.query('SELECT id,name FROM branches ORDER BY name');
        return {
            branches: all
                ? branches
                : branches.filter((b) => departments.some((d) => d.branchId === b.id)),
            departments,
            people,
            teams: teams.map((t) => ({
                ...t,
                active: !!t.active,
                members: members.filter((m) => m.teamId === t.id && m.departmentId === t.departmentId),
            })),
        };
    }
    async save(id, dto, actor) {
        this.ready();
        if (!['admin', 'manager'].includes(actor.role))
            throw new common_1.ForbiddenException();
        return this.db.transaction(async (db) => {
            const [department] = await db.query('SELECT id FROM departments WHERE id=? FOR UPDATE', [dto.departmentId]);
            if (!department ||
                (actor.role === 'manager' && actor.departmentId !== department.id))
                throw new common_1.ForbiddenException('Chỉ quản lý nhóm trong khoa của mình');
            const [old] = id
                ? await db.query('SELECT * FROM organization_teams WHERE id=? FOR UPDATE', [id])
                : [];
            if (id &&
                (!old ||
                    (actor.role === 'manager' && old.departmentId !== actor.departmentId)))
                throw new common_1.NotFoundException('Không tìm thấy nhóm');
            if (old && old.departmentId !== dto.departmentId)
                throw new common_1.BadRequestException('Không đổi khoa của nhóm đã tạo; hãy tạo nhóm mới để giữ lịch sử');
            const [leader] = await db.query('SELECT id,role,departmentId,isActive FROM users WHERE id=? FOR UPDATE', [dto.leaderId]);
            if (!leader ||
                !leader.isActive ||
                !['leader', 'manager'].includes(leader.role) ||
                leader.departmentId !== dto.departmentId)
                throw new common_1.BadRequestException('Trưởng nhóm phải có quyền trưởng nhóm/trưởng khoa, đang hoạt động và thuộc khoa');
            const members = dto.members ?? [];
            const ids = members.map((m) => m.userId);
            if (new Set(ids).size !== ids.length || ids.length > 200)
                throw new common_1.BadRequestException('Thành viên trùng hoặc vượt quá 200 người');
            if (ids.length) {
                const people = await db.query('SELECT id,departmentId,isActive,role FROM users WHERE id IN (' +
                    ids.map(() => '?').join(',') +
                    ') FOR UPDATE', ids);
                if (people.length !== ids.length ||
                    people.some((p) => p.departmentId !== dto.departmentId ||
                        !p.isActive ||
                        ['admin', 'viewer'].includes(p.role)))
                    throw new common_1.BadRequestException('Thành viên phải là nhân sự đang hoạt động trong khoa');
            }
            const name = String(dto.name).trim();
            if (!name)
                throw new common_1.BadRequestException('Tên nhóm không được trống');
            const before = old
                ? {
                    ...old,
                    members: await db.query('SELECT userId,position FROM organization_members WHERE teamId=?', [id]),
                }
                : null;
            if (id)
                await db.query('UPDATE organization_teams SET name=?,leaderId=?,active=? WHERE id=?', [name, dto.leaderId, dto.active !== false, id]);
            else {
                const result = await db.query('INSERT INTO organization_teams(name,departmentId,leaderId,active,createdById) VALUES(?,?,?,?,?)', [
                    name,
                    dto.departmentId,
                    dto.leaderId,
                    dto.active !== false,
                    actor.id,
                ]);
                id = Number(result.insertId);
            }
            await db.query('DELETE FROM organization_members WHERE teamId=?', [id]);
            for (const member of members)
                await db.query('INSERT INTO organization_members(teamId,userId,position) VALUES(?,?,?)', [
                    id,
                    member.userId,
                    String(member.position ?? '')
                        .trim()
                        .slice(0, 100),
                ]);
            await db.query('INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,beforeData,afterData) VALUES(?,?,?,?,?,?,?,?,?)', [
                actor.id,
                actor.name ?? 'Tài khoản ' + actor.id,
                dto.departmentId,
                'team',
                id,
                old ? 'team.update' : 'team.create',
                name,
                before ? JSON.stringify(before) : null,
                JSON.stringify({ ...dto, name }),
            ]);
            return { id };
        });
    }
};
exports.OrganizationService = OrganizationService;
exports.OrganizationService = OrganizationService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeorm_1.DataSource])
], OrganizationService);
//# sourceMappingURL=organization.service.js.map