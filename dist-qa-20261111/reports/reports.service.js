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
exports.ReportsService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const report_entity_1 = require("./entities/report.entity");
const report_period_1 = require("./report-period");
const work_policy_1 = require("../work/work-policy");
let ReportsService = class ReportsService {
    reports;
    db;
    constructor(reports, db) {
        this.reports = reports;
        this.db = db;
    }
    async tasks(start, end, scope, id) {
        let filter = 't.dueDate>=? AND t.dueDate<=?';
        const values = [start, end];
        if (!['company', 'department', 'branch', 'user'].includes(scope))
            throw new common_1.BadRequestException('Phạm vi báo cáo không hợp lệ');
        if (id !== undefined && (!Number.isInteger(id) || id <= 0))
            throw new common_1.BadRequestException('Mã phạm vi không hợp lệ');
        if ((scope === 'company' && id !== undefined) ||
            (scope !== 'company' && id === undefined))
            throw new common_1.BadRequestException('Cần chọn đúng phạm vi và mã phạm vi báo cáo');
        if (id) {
            filter +=
                scope === 'department'
                    ? ' AND u.departmentId=?'
                    : scope === 'user'
                        ? ' AND t.assigneeId=?'
                        : scope === 'branch'
                            ? ' AND COALESCE(d.branchId,u.branchId)=?'
                            : ' AND 1=0';
            values.push(id);
        }
        const enabled = process.env.WORK_FOUNDATION_ENABLED === 'true';
        const join = enabled ? ' LEFT JOIN task_operations m ON m.taskId=t.id' : '';
        if (enabled)
            filter += ' AND m.deletedAt IS NULL';
        const rows = await this.db.query('SELECT t.*,u.name assignee,u.departmentId,d.name department' +
            (enabled
                ? ",m.completedAt,DATE_FORMAT(m.completedAt,'%Y-%m-%d') completedDay"
                : '') +
            ' FROM tasks t LEFT JOIN users u ON u.id=t.assigneeId LEFT JOIN departments d ON d.id=u.departmentId' +
            join +
            ' WHERE ' +
            filter +
            ' ORDER BY t.dueDate,t.id', values);
        return rows.map((t) => ({
            ...t,
            id: String(t.id),
            dueDate: t.dueDate instanceof Date
                ? (0, work_policy_1.vietnamDay)(t.dueDate)
                : String(t.dueDate).slice(0, 10),
            time: t.dueDate instanceof Date
                ? (0, work_policy_1.vietnamDay)(t.dueDate)
                : String(t.dueDate).slice(0, 10),
            departmentName: t.department,
            priority: String(t.priority).replace(/^./, (s) => s.toUpperCase()),
        }));
    }
    async findAll(period, scope, scopeId, date = (0, work_policy_1.vietnamDay)()) {
        const bounds = (0, report_period_1.periodBounds)(period, date), previous = (0, report_period_1.previousPeriod)(period, date);
        const [tasks, before] = await Promise.all([
            this.tasks(bounds.start, bounds.end, scope, scopeId),
            this.tasks(previous.start, previous.end, scope, scopeId),
        ]);
        const today = (0, work_policy_1.vietnamDay)();
        const done = tasks.filter((t) => t.status === 'done'), late = tasks.filter((t) => (t.status !== 'done' && t.dueDate < today) ||
            (t.status === 'done' && t.completedAt && t.completedDay > t.dueDate));
        const percent = (rows) => rows.length
            ? (rows.filter((t) => t.status === 'done').length * 100) / rows.length
            : 0;
        const chartData = [];
        for (let cursor = new Date(bounds.start + 'T00:00:00Z'); cursor.toISOString().slice(0, 10) <= bounds.end; cursor.setUTCDate(cursor.getUTCDate() + 1)) {
            const key = cursor.toISOString().slice(0, 10), day = tasks.filter((t) => t.dueDate === key);
            chartData.push({
                label: period === 'month'
                    ? key.slice(8)
                    : period === 'week'
                        ? ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'][cursor.getUTCDay()]
                        : key.slice(5),
                value: Math.round(percent(day)),
                done: day.filter((t) => t.status === 'done').length,
            });
        }
        const names = [
            ...new Set(tasks.map((t) => t.department || 'Chưa có khoa')),
        ];
        const categories = names.map((name) => {
            const group = tasks.filter((t) => (t.department || 'Chưa có khoa') === name);
            return {
                name,
                progress: Math.round(percent(group)),
                count: group.length,
                tone: 'blue',
            };
        });
        const onTime = done.filter((t) => t.completedAt && t.completedDay <= t.dueDate).length;
        return {
            period,
            date,
            scope,
            scopeId,
            data: {
                totalTasks: tasks.length,
                completedTasks: done.length,
                lateTasks: late.length,
                avgScore: percent(tasks),
                onTimeTasks: onTime,
                completionDateUnknown: done.filter((t) => !t.completedAt).length,
                chartData,
                categories,
                tasks,
                highlights: late.slice(0, 10).map((t) => ({
                    name: t.title,
                    status: t.status,
                    delta: 'Quá hạn ' + t.dueDate,
                })),
                comparison: {
                    previousStart: previous.start,
                    previousEnd: previous.end,
                    previousTotal: before.length,
                    previousCompleted: before.filter((t) => t.status === 'done').length,
                    completionRateDelta: Math.round((percent(tasks) - percent(before)) * 10) / 10,
                    taskCountChangePercent: before.length
                        ? Math.round(((tasks.length - before.length) * 1000) / before.length) / 10
                        : null,
                },
            },
        };
    }
    async generate(only) {
        const saved = [];
        for (const period of only ? [only] : ['week', 'month']) {
            const report = await this.findAll(period, 'company');
            const value = (0, report_period_1.periodBounds)(period, report.date).start;
            const existing = await this.reports.findOneBy({
                periodType: period,
                periodValue: value,
                scope: 'company',
                scopeId: (0, typeorm_2.IsNull)(),
            });
            saved.push(await this.reports.save({
                ...existing,
                periodType: period,
                periodValue: value,
                scope: 'company',
                data: report.data,
                generatedAt: new Date(),
            }));
        }
        return { generated: saved.length, reportIds: saved.map((row) => row.id) };
    }
    async saveReport(periodType, scope, scopeId, data) {
        if (!['week', 'month'].includes(periodType) ||
            !['user', 'department', 'branch', 'company'].includes(scope))
            throw new common_1.BadRequestException('Thông tin báo cáo không hợp lệ');
        return this.reports.save(this.reports.create({
            periodType,
            scope: scope,
            scopeId,
            periodValue: (0, report_period_1.periodBounds)(periodType).start,
            data,
        }));
    }
};
exports.ReportsService = ReportsService;
exports.ReportsService = ReportsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(report_entity_1.ReportEntity)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.DataSource])
], ReportsService);
//# sourceMappingURL=reports.service.js.map