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
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.WorkSearchController = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../common/guards/roles.guard");
const work_policy_1 = require("./work-policy");
let WorkSearchController = class WorkSearchController {
    db;
    constructor(db) {
        this.db = db;
    }
    capabilities() {
        return { enabled: process.env.WORK_SEARCH_ENABLED === 'true' };
    }
    async search(req, raw = '', type = 'all', rawPage = '1') {
        if (process.env.WORK_SEARCH_ENABLED !== 'true' ||
            process.env.WORK_FOUNDATION_ENABLED !== 'true')
            throw new common_1.ServiceUnavailableException('Tìm kiếm toàn cục chưa được bật');
        const q = String(raw).trim();
        if (q.length < 2 ||
            q.length > 100 ||
            !['all', 'tasks', 'people', 'departments', 'reports'].includes(type))
            throw new common_1.BadRequestException('Nhập từ 2 đến 100 ký tự và loại tìm kiếm hợp lệ');
        const actor = req.user, page = Math.max(1, Math.min(100000, Math.trunc(Number(rawPage) || 1))), limit = type === 'all' ? 8 : 25, offset = (page - 1) * limit;
        const scope = (0, work_policy_1.workScope)(actor);
        const groups = [];
        const query = async (kind, from, where, values, fields, map) => {
            if (type !== 'all' && type !== kind)
                return;
            const [count] = await this.db.query('SELECT COUNT(*) total ' + from + ' WHERE ' + where, values);
            const rows = await this.db.query('SELECT ' +
                fields +
                ' ' +
                from +
                ' WHERE ' +
                where +
                ' ORDER BY 1 DESC LIMIT ? OFFSET ?', [...values, limit, offset]);
            groups.push({
                type: kind,
                total: Number(count.total),
                items: rows.map(map),
            });
        };
        await query('tasks', 'FROM tasks t JOIN users u ON u.id=t.assigneeId LEFT JOIN task_operations m ON m.taskId=t.id', `(${scope.sql}) AND m.deletedAt IS NULL AND LOCATE(LOWER(?),LOWER(t.title))>0`, [...scope.values, q], 't.id,t.title,u.name assignee', (row) => ({
            id: row.id,
            title: row.title,
            subtitle: row.assignee,
            href: '/workflow/tasks/' + row.id,
        }));
        const personScope = actor.role === 'staff'
            ? 'u.id=?'
            : scope.sql.replaceAll('t.assigneeId', 'u.id');
        const personValues = actor.role === 'staff' ? [actor.id] : scope.values;
        await query('people', 'FROM users u', `(${personScope}) AND u.isActive=true AND LOCATE(LOWER(?),LOWER(u.name))>0`, [...personValues, q], 'u.id,u.name,u.role', (row) => ({
            id: row.id,
            title: row.name,
            subtitle: row.role,
            href: ['admin', 'manager'].includes(actor.role)
                ? '/employees/' + row.id
                : row.id === actor.id
                    ? '/account'
                    : '/organization',
        }));
        const all = ['admin', 'viewer'].includes(actor.role);
        if (['admin', 'manager', 'leader', 'viewer'].includes(actor.role))
            await query('departments', 'FROM departments d', `${all ? '1=1' : 'd.id=?'} AND LOCATE(LOWER(?),LOWER(d.name))>0`, all ? [q] : [actor.departmentId ?? -1, q], 'd.id,d.name', (row) => ({
                id: row.id,
                title: row.name,
                subtitle: 'Khoa/phòng',
                href: ['admin', 'manager'].includes(actor.role)
                    ? '/departments/' + row.id
                    : '/organization',
            }));
        if (actor.role === 'admin')
            await query('reports', 'FROM reports r', "LOCATE(LOWER(?),LOWER(CONCAT(r.periodType,' ',r.periodValue,' ',CASE WHEN r.periodType='week' THEN 'tuần' ELSE 'tháng' END)))>0", [q], 'r.id,r.periodType,r.periodValue', (row) => ({
                id: row.id,
                title: 'Báo cáo ' +
                    (row.periodType === 'week' ? 'tuần' : 'tháng') +
                    ' ' +
                    row.periodValue,
                subtitle: 'Báo cáo đã lưu',
                href: '/reports',
            }));
        return { query: q, page, limit, groups };
    }
};
exports.WorkSearchController = WorkSearchController;
__decorate([
    (0, common_1.Get)('capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], WorkSearchController.prototype, "capabilities", null);
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('q')),
    __param(2, (0, common_1.Query)('type')),
    __param(3, (0, common_1.Query)('page')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object, Object, Object]),
    __metadata("design:returntype", Promise)
], WorkSearchController.prototype, "search", null);
exports.WorkSearchController = WorkSearchController = __decorate([
    (0, common_1.Controller)('work/search'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [typeorm_1.DataSource])
], WorkSearchController);
//# sourceMappingURL=work-search.controller.js.map