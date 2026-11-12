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
exports.WorkDashboardController = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../common/guards/roles.guard");
const work_policy_1 = require("./work-policy");
const review_delegation_policy_1 = require("./review-delegation-policy");
const work_coordination_policy_1 = require("./work-coordination-policy");
const work_collaboration_policy_1 = require("./work-collaboration-policy");
let WorkDashboardController = class WorkDashboardController {
    db;
    constructor(db) {
        this.db = db;
    }
    capabilities() {
        return {
            enabled: process.env.ROLE_DASHBOARD_ENABLED === 'true' &&
                process.env.WORK_FOUNDATION_ENABLED === 'true',
        };
    }
    async overview(req) {
        if (!this.capabilities().enabled)
            throw new common_1.ServiceUnavailableException('Tổng quan vai trò chưa được bật');
        const actor = req.user, scope = (0, work_policy_1.workScope)(actor), today = (0, work_policy_1.vietnamDay)(), range = new Date(today + 'T00:00:00Z');
        range.setUTCDate(range.getUTCDate() - 6);
        const since = range.toISOString().slice(0, 10), delegated = (0, review_delegation_policy_1.delegatedReviewSql)(actor);
        const from = ' FROM tasks t JOIN users u ON u.id=t.assigneeId LEFT JOIN departments d ON d.id=u.departmentId LEFT JOIN task_operations m ON m.taskId=t.id WHERE m.deletedAt IS NULL AND (' +
            scope.sql +
            ')';
        const [raw] = await this.db.query("SELECT COUNT(*) total,SUM(t.status='done') completed,SUM(t.status='doing') doing,SUM(t.status='todo') waiting,SUM(t.status<>'done' AND t.dueDate<?) overdue,SUM(t.status<>'done' AND t.dueDate=?) dueToday,SUM(m.approvalState='submitted') awaitingApproval,COUNT(DISTINCT u.departmentId) departments,COUNT(DISTINCT u.id) people" +
            from, [today, today, ...scope.values]);
        const [own] = await this.db.query('SELECT COUNT(*) total' +
            from +
            " AND m.approvalState='submitted' AND (m.reviewerId=? OR (" +
            delegated.sql +
            '))', [...scope.values, actor.id, ...delegated.values]);
        const counts = Object.fromEntries(Object.entries(raw).map(([key, value]) => [key, Number(value || 0)]));
        const completed = await this.db.query("SELECT DATE_FORMAT(m.completedAt,'%Y-%m-%d') day,COUNT(*) total" +
            from +
            " AND t.status='done' AND m.completedAt>=? AND m.completedAt<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY DATE(m.completedAt) ORDER BY 1", [...scope.values, since, today]);
        const distribution = actor.role === 'staff'
            ? []
            : await this.db.query('SELECT ' +
                (['admin', 'viewer'].includes(actor.role)
                    ? "u.departmentId id,COALESCE(d.name,'Chưa gán khoa') name"
                    : 'u.id,u.name') +
                ",COUNT(*) total,SUM(t.status='done') completed,SUM(t.status<>'done' AND t.dueDate<?) overdue" +
                from +
                ' GROUP BY ' +
                (['admin', 'viewer'].includes(actor.role)
                    ? 'u.departmentId,d.name'
                    : 'u.id,u.name') +
                ' ORDER BY overdue DESC,total DESC LIMIT 8', [today, ...scope.values]);
        let timeSeconds = 0, pendingHandoffs = 0, requiredFields = 0;
        if ((0, work_coordination_policy_1.coordinationEnabled)()) {
            const start = today + ' 00:00:00', finish = today + ' 23:59:59';
            const [time] = await this.db.query('SELECT COALESCE(SUM(GREATEST(0,LEAST(seconds,TIMESTAMPDIFF(SECOND,GREATEST(startedAt,?),LEAST(endedAt,?))))),0) seconds FROM task_time_entries WHERE userId=? AND endedAt>=? AND startedAt<=?', [start, finish, actor.id, start, finish]);
            timeSeconds = Number(time.seconds);
            const [active] = await this.db.query('SELECT COALESCE(SUM(GREATEST(0,TIMESTAMPDIFF(SECOND,GREATEST(startedAt,?),LEAST(DATE_ADD(startedAt,INTERVAL 12 HOUR),DATE_ADD(UTC_TIMESTAMP(),INTERVAL 7 HOUR),?)))),0) seconds FROM task_timers WHERE userId=?', [start, finish, actor.id]);
            timeSeconds += Number(active.seconds);
            const [handoffs] = await this.db.query("SELECT COUNT(*) total FROM work_handoffs WHERE state='pending' AND (initiatorId=? OR receiverId=?)", [actor.id, actor.id]);
            pendingHandoffs = Number(handoffs.total);
        }
        if ((0, work_collaboration_policy_1.collaborationEnabled)()) {
            const [fields] = await this.db.query('SELECT COUNT(*) total FROM task_checklist_items i JOIN tasks t ON t.id=i.taskId JOIN users u ON u.id=t.assigneeId LEFT JOIN task_operations m ON m.taskId=t.id WHERE m.deletedAt IS NULL AND (' +
                scope.sql +
                ") AND i.completed=false AND i.fieldType IN ('number','signature')", scope.values);
            requiredFields = Number(fields.total);
        }
        return {
            role: actor.role,
            departmentId: actor.departmentId ?? null,
            day: today,
            since,
            counts,
            myAwaitingApproval: Number(own.total),
            pendingHandoffs,
            timeSeconds,
            requiredFields,
            trend: completed.map((row) => ({
                day: row.day,
                total: Number(row.total),
            })),
            distribution: distribution.map((row) => ({
                ...row,
                total: Number(row.total),
                completed: Number(row.completed),
                overdue: Number(row.overdue),
            })),
        };
    }
};
exports.WorkDashboardController = WorkDashboardController;
__decorate([
    (0, common_1.Get)('capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], WorkDashboardController.prototype, "capabilities", null);
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], WorkDashboardController.prototype, "overview", null);
exports.WorkDashboardController = WorkDashboardController = __decorate([
    (0, common_1.Controller)('work/dashboard'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [typeorm_1.DataSource])
], WorkDashboardController);
//# sourceMappingURL=work-dashboard.controller.js.map