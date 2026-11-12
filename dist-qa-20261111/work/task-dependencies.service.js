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
exports.TaskDependenciesService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const work_service_1 = require("./work.service");
const work_policy_1 = require("./work-policy");
const task_dependencies_1 = require("./task-dependencies");
let TaskDependenciesService = class TaskDependenciesService {
    db;
    work;
    constructor(db, work) {
        this.db = db;
        this.work = work;
    }
    requireFeature() {
        if (!(0, task_dependencies_1.dependenciesEnabled)())
            throw new common_1.ServiceUnavailableException('Chức năng phụ thuộc công việc chưa được bật');
    }
    editable(task, actor) {
        return (['admin', 'manager', 'leader'].includes(actor.role) &&
            task.status === 'todo' &&
            Number(task.progress) === 0 &&
            !['submitted', 'approved'].includes(task.approvalState));
    }
    async get(id, actor) {
        this.requireFeature();
        const task = await this.work.task(id, actor);
        const scope = (0, work_policy_1.workScope)(actor);
        const rows = await this.db.query(`SELECT e.dependencyId id,
        CASE WHEN (${scope.sql}) AND m.deletedAt IS NULL THEN t.title ELSE NULL END title,
        CASE WHEN t.id IS NOT NULL AND t.status='done' AND m.deletedAt IS NULL
          AND (m.reviewerId IS NULL OR m.approvalState='approved') THEN 1 ELSE 0 END completed
       FROM task_dependencies e LEFT JOIN tasks t ON t.id=e.dependencyId
       LEFT JOIN users u ON u.id=t.assigneeId LEFT JOIN task_operations m ON m.taskId=t.id
       WHERE e.taskId=? ORDER BY e.dependencyId`, [...scope.values, id]);
        const items = rows.map((row) => ({
            id: Number(row.id),
            title: row.title,
            completed: !!Number(row.completed),
        }));
        return {
            items,
            blocked: items.some((row) => !row.completed),
            canEdit: this.editable(task, actor),
        };
    }
    async save(id, parentIds, actor) {
        this.requireFeature();
        if (!['admin', 'manager', 'leader'].includes(actor.role))
            throw new common_1.ForbiddenException('Chỉ người quản lý được đặt phụ thuộc công việc');
        if (!Array.isArray(parentIds) ||
            parentIds.length > 50 ||
            parentIds.some((n) => !Number.isSafeInteger(n) || n < 1))
            throw new common_1.BadRequestException('Tối đa 50 công việc tiên quyết hợp lệ');
        const ids = [...new Set(parentIds)].sort((a, b) => a - b);
        await this.db.transaction(async (db) => {
            await db.query("SET time_zone = '+07:00'");
            await (0, task_dependencies_1.lockDependencyGraph)(db);
            const task = await this.work.task(id, actor, db, true);
            if (!this.editable(task, actor))
                throw new common_1.BadRequestException('Chỉ thay đổi phụ thuộc khi công việc chưa bắt đầu và chưa khóa');
            for (const parentId of ids)
                await this.work.task(parentId, actor, db);
            await (0, task_dependencies_1.assertNoDependencyCycle)(db, id, ids);
            const before = await db.query('SELECT dependencyId FROM task_dependencies WHERE taskId=? ORDER BY dependencyId', [id]);
            await db.query('DELETE FROM task_dependencies WHERE taskId=?', [id]);
            for (const parentId of ids)
                await db.query('INSERT INTO task_dependencies(taskId,dependencyId,createdById) VALUES(?,?,?)', [id, parentId, actor.id]);
            await db.query(`INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,beforeData,afterData)
         VALUES(?,?,?,'task',?,'dependencies.update',?,?,?)`, [
                actor.id,
                actor.name || 'Người dùng',
                task.departmentId ?? null,
                id,
                task.title,
                JSON.stringify({
                    dependencyIds: before.map((row) => Number(row.dependencyId)),
                }),
                JSON.stringify({ dependencyIds: ids }),
            ]);
        });
        return this.get(id, actor);
    }
};
exports.TaskDependenciesService = TaskDependenciesService;
exports.TaskDependenciesService = TaskDependenciesService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeorm_1.DataSource,
        work_service_1.WorkService])
], TaskDependenciesService);
//# sourceMappingURL=task-dependencies.service.js.map