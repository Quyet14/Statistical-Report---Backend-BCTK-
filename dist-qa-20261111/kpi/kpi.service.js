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
exports.KpiService = void 0;
const kpi_policy_service_1 = require("./kpi-policy.service");
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const report_period_1 = require("../reports/report-period");
const work_policy_1 = require("../work/work-policy");
const dateKey = (value) => value instanceof Date ? (0, work_policy_1.vietnamDay)(value) : String(value).slice(0, 10);
const kpi_score_entity_1 = require("./entities/kpi-score.entity");
const user_entity_1 = require("../users/entities/user.entity");
const task_entity_1 = require("../tasks/entities/task.entity");
let KpiService = class KpiService {
    scoresRepository;
    usersRepository;
    tasksRepository;
    policies;
    constructor(scoresRepository, usersRepository, tasksRepository, policies) {
        this.scoresRepository = scoresRepository;
        this.usersRepository = usersRepository;
        this.tasksRepository = tasksRepository;
        this.policies = policies;
    }
    async periodTasks(ids, period, date) {
        const bounds = (0, report_period_1.periodBounds)(period, date);
        if (!ids.length)
            return [];
        const rows = process.env.WORK_FOUNDATION_ENABLED === 'true'
            ? await this.tasksRepository.query("SELECT t.*,DATE_FORMAT(m.completedAt,'%Y-%m-%d') completedDay FROM tasks t LEFT JOIN task_operations m ON m.taskId=t.id WHERE t.assigneeId IN (" +
                ids.map(() => '?').join(',') +
                ') AND t.dueDate>=? AND t.dueDate<=? AND m.deletedAt IS NULL', [...ids, bounds.start, bounds.end])
            : await this.tasksRepository.find({
                where: {
                    assigneeId: (0, typeorm_2.In)(ids),
                    dueDate: (0, typeorm_2.Between)(bounds.start, bounds.end),
                },
            });
        return rows.map((task) => ({
            ...task,
            dueDate: dateKey(task.dueDate),
        }));
    }
    counts(tasks) {
        const completed = tasks.filter((task) => task.status === 'done');
        const today = (0, work_policy_1.vietnamDay)();
        return {
            totalCount: tasks.length,
            completedCount: completed.length,
            lateCount: tasks.filter((task) => task.status === 'done'
                ? task.completedDay && task.completedDay > String(task.dueDate)
                : String(task.dueDate) < today).length,
            onTimeCount: completed.filter((task) => task.completedDay && task.completedDay <= String(task.dueDate)).length,
            completionDateUnknown: completed.filter((task) => !task.completedDay)
                .length,
            score: tasks.length ? (completed.length * 100) / tasks.length : 0,
        };
    }
    async getUserKpi(userId, periodType, viewer, date = (0, work_policy_1.vietnamDay)()) {
        const user = await this.usersRepository.findOneBy({ id: userId });
        if (!user)
            throw new common_1.NotFoundException('Không tìm thấy nhân sự');
        const leaderVisible = viewer.role === 'leader'
            ? await this.usersRepository.query('SELECT u.id FROM users u JOIN organization_members om ON om.userId=u.id JOIN organization_teams og ON og.id=om.teamId WHERE u.id=? AND og.leaderId=? AND og.active=true AND og.departmentId=u.departmentId AND u.departmentId=?', [userId, viewer.id, viewer.departmentId ?? -1])
            : [];
        const allowed = ['admin', 'viewer'].includes(viewer.role) ||
            (viewer.role === 'manager' &&
                viewer.departmentId != null &&
                user.departmentId != null &&
                Number(viewer.departmentId) === Number(user.departmentId)) ||
            (['staff', 'leader'].includes(viewer.role) && viewer.id === userId) ||
            leaderVisible.length > 0;
        if (!allowed)
            throw new common_1.ForbiddenException('Bạn không có quyền xem KPI của nhân sự này');
        const tasks = await this.periodTasks([userId], periodType, date);
        return {
            userId,
            periodType,
            ...(0, report_period_1.periodBounds)(periodType, date),
            ...this.counts(tasks),
            ...(this.policies
                ? this.policies.score(tasks, user, await this.policies.load([userId], periodType, date))
                : {}),
        };
    }
    async getRanking(periodType, viewer, date = (0, work_policy_1.vietnamDay)()) {
        const bounds = (0, report_period_1.periodBounds)(periodType, date);
        const isAdmin = ['admin', 'viewer'].includes(viewer.role);
        if (!isAdmin && !['manager', 'leader'].includes(viewer.role))
            throw new common_1.ForbiddenException('Bạn không có quyền xem bảng xếp hạng KPI');
        if (!isAdmin && viewer.departmentId == null)
            return [];
        const users = viewer.role === 'leader'
            ? await this.usersRepository.query('SELECT DISTINCT u.id,u.name,u.departmentId FROM users u WHERE u.departmentId=? AND (u.id=? OR EXISTS(SELECT 1 FROM organization_members om JOIN organization_teams og ON og.id=om.teamId WHERE om.userId=u.id AND og.leaderId=? AND og.departmentId=u.departmentId AND og.active=true))', [viewer.departmentId ?? -1, viewer.id, viewer.id])
            : await this.usersRepository.find({
                where: isAdmin ? {} : { departmentId: viewer.departmentId },
            });
        if (!users.length)
            return [];
        const usersById = new Map(users.map((user) => [user.id, user]));
        const tasks = await this.periodTasks(users.map((user) => user.id), periodType, date);
        const grouped = new Map();
        for (const task of tasks) {
            if (task.assigneeId == null || !usersById.has(task.assigneeId))
                continue;
            grouped.set(task.assigneeId, [
                ...(grouped.get(task.assigneeId) ?? []),
                task,
            ]);
        }
        const settings = await this.policies?.load(users.map((user) => user.id), periodType, date);
        for (const snapshot of settings?.snapshots ?? [])
            if (usersById.has(snapshot.userId) && !grouped.has(snapshot.userId))
                grouped.set(snapshot.userId, []);
        return [...grouped.entries()]
            .map(([userId, userTasks]) => ({
            userId,
            name: usersById.get(userId).name,
            departmentId: usersById.get(userId).departmentId ?? null,
            ...this.counts(userTasks),
            ...(this.policies && settings
                ? this.policies.score(userTasks, usersById.get(userId), settings)
                : {}),
            ...bounds,
            periodType,
        }))
            .sort((left, right) => right.score - left.score || left.name.localeCompare(right.name));
    }
};
exports.KpiService = KpiService;
exports.KpiService = KpiService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(kpi_score_entity_1.KpiScoreEntity)),
    __param(1, (0, typeorm_1.InjectRepository)(user_entity_1.UserEntity)),
    __param(2, (0, typeorm_1.InjectRepository)(task_entity_1.TaskEntity)),
    __param(3, (0, common_1.Optional)()),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository,
        typeorm_2.Repository,
        kpi_policy_service_1.KpiPolicyService])
], KpiService);
//# sourceMappingURL=kpi.service.js.map