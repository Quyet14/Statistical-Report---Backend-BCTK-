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
exports.WorkCoordinationService = void 0;
const work_collaboration_policy_1 = require("./work-collaboration-policy");
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const work_service_1 = require("./work.service");
const task_dependencies_1 = require("./task-dependencies");
const work_coordination_policy_1 = require("./work-coordination-policy");
const patient_data_policy_1 = require("../common/patient-data-policy");
const decode = (v) => (typeof v === 'string' ? JSON.parse(v) : v);
let WorkCoordinationService = class WorkCoordinationService {
    db;
    work;
    constructor(db, work) {
        this.db = db;
        this.work = work;
    }
    ready() {
        if (!(0, work_coordination_policy_1.coordinationEnabled)())
            throw new common_1.ServiceUnavailableException('Chức năng điều phối mở rộng chưa được bật');
    }
    manage(actor) {
        if (!['admin', 'manager', 'leader'].includes(actor.role))
            throw new common_1.ForbiddenException('Chỉ người quản lý được thực hiện');
    }
    writable(task) {
        if (task.status === 'done' ||
            ['submitted', 'approved'].includes(task.approvalState))
            throw new common_1.ConflictException('Công việc đã hoàn thành hoặc đang khóa');
    }
    reason(value) {
        const reason = String(value ?? '').trim();
        if (reason.length < 3 || reason.length > 1000)
            throw new common_1.BadRequestException('Lý do cần từ 3 đến 1000 ký tự');
        (0, patient_data_policy_1.assertOperationalText)(reason);
        return reason;
    }
    ids(values) {
        if (!Array.isArray(values) ||
            !values.length ||
            values.length > 200 ||
            values.some((n) => !Number.isSafeInteger(n) || n < 1) ||
            new Set(values).size !== values.length)
            throw new common_1.BadRequestException('Chọn từ 1 đến 200 công việc không trùng nhau');
        return [...values].sort((a, b) => a - b);
    }
    async tx(fn) {
        this.ready();
        return this.db.transaction(async (db) => {
            await db.query("SET time_zone='+07:00'");
            await (0, task_dependencies_1.lockDependencyGraph)(db);
            return fn(db);
        });
    }
    async audit(db, actor, task, action, before, after) {
        await db.query("INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,beforeData,afterData) VALUES(?,?,?,'task',?,?,?,?,?)", [
            actor.id,
            actor.name || 'Người dùng',
            task.departmentId ?? null,
            task.id,
            action,
            task.title,
            JSON.stringify(before),
            JSON.stringify(after),
        ]);
    }
    async details(id, actor) {
        this.ready();
        const task = await this.work.task(id, actor);
        const [detail] = await this.db.query('SELECT estimateMinutes,returnRequestedBy,returnReason FROM task_work_details WHERE taskId=?', [id]);
        const [sum] = await this.db.query('SELECT COALESCE(SUM(seconds),0) seconds FROM task_time_entries WHERE taskId=?', [id]);
        const activeTimers = await this.db.query("SELECT userId,actorName,DATE_FORMAT(startedAt,'%Y-%m-%dT%H:%i:%s+07:00') startedAt,GREATEST(0,LEAST(43200,TIMESTAMPDIFF(SECOND,startedAt,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 7 HOUR)))) seconds FROM task_timers WHERE taskId=?", [id]);
        const active = activeTimers.find((timer) => timer.userId === actor.id);
        const contributor = await (0, work_collaboration_policy_1.isContributor)(this.db, id, actor.id);
        const entries = await this.db.query("SELECT id,userId,actorName,seconds,DATE_FORMAT(startedAt,'%Y-%m-%dT%H:%i:%s+07:00') startedAt,DATE_FORMAT(endedAt,'%Y-%m-%dT%H:%i:%s+07:00') endedAt FROM task_time_entries WHERE taskId=? ORDER BY id DESC LIMIT 20", [id]);
        const unlocked = task.status !== 'done' &&
            !['submitted', 'approved'].includes(task.approvalState);
        return {
            estimateMinutes: Number(detail?.estimateMinutes || 0),
            totalSeconds: Number(sum.seconds) +
                activeTimers.reduce((sum, timer) => sum + Number(timer.seconds), 0),
            activeTimer: active || null,
            activeTimers,
            entries,
            returnRequestedBy: detail?.returnRequestedBy || null,
            returnReason: detail?.returnReason || null,
            canManage: ['admin', 'manager', 'leader'].includes(actor.role),
            canStart: unlocked &&
                (task.assigneeId === actor.id || contributor) &&
                actor.role !== 'viewer' &&
                !detail?.returnRequestedBy,
            canReturn: unlocked &&
                task.assigneeId === actor.id &&
                actor.role !== 'viewer' &&
                !detail?.returnRequestedBy,
            canWithdraw: detail?.returnRequestedBy === actor.id,
            canTransfer: unlocked && ['admin', 'manager', 'leader'].includes(actor.role),
        };
    }
    async estimate(id, minutes, actor) {
        this.manage(actor);
        if (!Number.isSafeInteger(minutes) || minutes < 0 || minutes > 43200)
            throw new common_1.BadRequestException('Ước lượng từ 0 đến 43200 phút');
        await this.tx(async (db) => {
            const task = await this.work.task(id, actor, db, true);
            this.writable(task);
            const [old] = await db.query('SELECT estimateMinutes FROM task_work_details WHERE taskId=?', [id]);
            await db.query('INSERT INTO task_work_details(taskId,estimateMinutes) VALUES(?,?) ON DUPLICATE KEY UPDATE estimateMinutes=VALUES(estimateMinutes)', [id, minutes]);
            await this.audit(db, actor, task, 'estimate.update', { minutes: Number(old?.estimateMinutes || 0) }, { minutes });
        });
        return this.details(id, actor);
    }
    async start(id, actor) {
        await this.tx(async (db) => {
            const task = await this.work.task(id, actor, db, true);
            this.writable(task);
            if ((task.assigneeId !== actor.id &&
                !(await (0, work_collaboration_policy_1.isContributor)(db, id, actor.id))) ||
                actor.role === 'viewer')
                throw new common_1.ForbiddenException('Chỉ người thực hiện được bắt đầu đo giờ');
            await (0, task_dependencies_1.assertDependenciesComplete)(db, id);
            await (0, work_coordination_policy_1.assertNotReturned)(db, id);
            const [active] = await db.query('SELECT taskId,TIMESTAMPDIFF(SECOND,startedAt,NOW()) seconds FROM task_timers WHERE userId=? FOR UPDATE', [actor.id]);
            if (active && Number(active.seconds) >= 43200)
                await (0, work_coordination_policy_1.closeTimers)(db, active.taskId, actor.id);
            else if (active)
                throw new common_1.ConflictException('Bạn đang đo giờ một công việc. Hãy dừng trước khi bắt đầu phiên mới');
            await db.query('INSERT INTO task_timers(userId,taskId,actorName,startedAt) VALUES(?,?,?,NOW())', [actor.id, id, actor.name || 'Người dùng']);
            await db.query("UPDATE tasks SET status='doing' WHERE id=?", [id]);
            await this.audit(db, actor, task, 'timer.start', null, {
                userId: actor.id,
            });
        });
        return this.details(id, actor);
    }
    async stop(actor) {
        return this.tx(async (db) => {
            const [timer] = await db.query('SELECT taskId FROM task_timers WHERE userId=? FOR UPDATE', [actor.id]);
            if (timer)
                await (0, work_coordination_policy_1.closeTimers)(db, timer.taskId, actor.id);
            return { stopped: true };
        });
    }
    async requestReturn(id, reason, actor) {
        reason = this.reason(reason);
        await this.tx(async (db) => {
            const task = await this.work.task(id, actor, db, true);
            this.writable(task);
            if (task.assigneeId !== actor.id || actor.role === 'viewer')
                throw new common_1.ForbiddenException('Chỉ người thực hiện được yêu cầu trả việc');
            await (0, work_coordination_policy_1.assertNotReturned)(db, id);
            await (0, work_coordination_policy_1.closeTimers)(db, id);
            await db.query('INSERT INTO task_work_details(taskId,returnRequestedBy,returnReason,returnedAt) VALUES(?,?,?,NOW()) ON DUPLICATE KEY UPDATE returnRequestedBy=VALUES(returnRequestedBy),returnReason=VALUES(returnReason),returnedAt=NOW()', [id, actor.id, reason]);
            await this.audit(db, actor, task, 'return.request', null, { reason });
        });
        return this.details(id, actor);
    }
    async resolveReturn(id, reason, actor) {
        reason = this.reason(reason);
        await this.tx(async (db) => {
            const task = await this.work.task(id, actor, db, true);
            const [old] = await db.query('SELECT returnRequestedBy,returnReason FROM task_work_details WHERE taskId=?', [id]);
            if (!old?.returnRequestedBy)
                throw new common_1.ConflictException('Không có yêu cầu trả việc đang chờ');
            if (old.returnRequestedBy !== actor.id)
                this.manage(actor);
            await db.query('UPDATE task_work_details SET returnRequestedBy=NULL,returnReason=NULL,returnedAt=NULL WHERE taskId=?', [id]);
            await this.audit(db, actor, task, 'return.resolve', old, { reason });
        });
        return this.details(id, actor);
    }
    async validateTransfer(db, ids, receiverId, actor) {
        this.manage(actor);
        const tasks = [];
        for (const id of ids) {
            const task = await this.work.task(id, actor, db, true);
            this.writable(task);
            if (task.assigneeId === receiverId)
                throw new common_1.BadRequestException('Người nhận đã là người thực hiện một việc được chọn');
            await this.work.validateAssignment(receiverId, task.reviewerId, actor, db);
            if ((0, work_collaboration_policy_1.collaborationEnabled)()) {
                const steps = await db.query('SELECT reviewerId FROM task_approval_steps WHERE taskId=?', [id]);
                for (const step of steps)
                    await this.work.validateAssignment(receiverId, step.reviewerId, actor, db);
            }
            tasks.push(task);
        }
        return tasks;
    }
    async move(db, tasks, receiverId, reason, actor, handoffId) {
        for (const task of tasks) {
            await (0, work_coordination_policy_1.closeTimers)(db, task.id);
            await db.query('UPDATE tasks SET assigneeId=? WHERE id=?', [
                receiverId,
                task.id,
            ]);
            if ((0, work_collaboration_policy_1.collaborationEnabled)())
                await db.query('DELETE FROM task_participants WHERE taskId=? AND userId=?', [task.id, receiverId]);
            await db.query('UPDATE task_work_details SET returnRequestedBy=NULL,returnReason=NULL,returnedAt=NULL WHERE taskId=?', [task.id]);
            await this.audit(db, actor, task, 'assignment.transfer', { assigneeId: task.assigneeId }, { assigneeId: receiverId, reason, handoffId: handoffId ?? null });
        }
    }
    async transfer(id, receiverId, reason, actor) {
        reason = this.reason(reason);
        await this.tx(async (db) => {
            const tasks = await this.validateTransfer(db, [id], receiverId, actor);
            await this.move(db, tasks, receiverId, reason, actor);
        });
        return { transferred: true };
    }
    async createHandoff(taskIds, receiverId, reason, actor) {
        const ids = this.ids(taskIds);
        reason = this.reason(reason);
        return this.tx(async (db) => {
            const tasks = await this.validateTransfer(db, ids, receiverId, actor);
            const result = await db.query("INSERT INTO work_handoffs(initiatorId,receiverId,reason,state,tasks) VALUES(?,?,?,'pending',?)", [
                actor.id,
                receiverId,
                reason,
                JSON.stringify(tasks.map((t) => ({ id: t.id, assigneeId: t.assigneeId }))),
            ]);
            for (const task of tasks)
                await this.audit(db, actor, task, 'handoff.request', null, {
                    handoffId: result.insertId,
                    receiverId,
                    reason,
                });
            await (0, work_collaboration_policy_1.workflowNotice)(db, tasks[0].id, receiverId, 'handoff', 'Bạn có đề nghị bàn giao công việc', tasks.length + ' công việc chờ tiếp nhận', '/workflow/handoffs', 'handoff:' + result.insertId + ':request');
            return { id: Number(result.insertId), state: 'pending' };
        });
    }
    async handoffs(actor, page = 1) {
        this.ready();
        page = Math.max(1, Math.min(100000, Math.trunc(Number(page) || 1)));
        const where = '(h.initiatorId=? OR h.receiverId=?)';
        const [count] = await this.db.query('SELECT COUNT(*) total FROM work_handoffs h WHERE ' + where, [actor.id, actor.id]);
        const items = await this.db.query("SELECT h.id,h.initiatorId,h.receiverId,h.reason,h.state,JSON_LENGTH(h.tasks) taskCount,u.name initiatorName,r.name receiverName,DATE_FORMAT(h.createdAt,'%Y-%m-%dT%H:%i:%s+07:00') createdAt FROM work_handoffs h LEFT JOIN users u ON u.id=h.initiatorId LEFT JOIN users r ON r.id=h.receiverId WHERE " +
            where +
            ' ORDER BY h.id DESC LIMIT 20 OFFSET ?', [actor.id, actor.id, (page - 1) * 20]);
        return { items, total: Number(count.total), page };
    }
    async proposal(id, actor, db) {
        const [row] = await db.query('SELECT * FROM work_handoffs WHERE id=?', [
            id,
        ]);
        if (!row || ![row.initiatorId, row.receiverId].includes(actor.id))
            throw new common_1.NotFoundException('Không tìm thấy bàn giao');
        return row;
    }
    async proposer(row, db) {
        const [owner] = await db.query('SELECT id,name,role,departmentId,isActive FROM users WHERE id=?', [row.initiatorId]);
        if (!owner?.isActive)
            throw new common_1.ConflictException('Người đề nghị không còn hoạt động');
        this.manage(owner);
        return owner;
    }
    async handoffDetail(id, actor) {
        return this.tx(async (db) => {
            const row = await this.proposal(id, actor, db);
            if (row.state !== 'pending')
                throw new common_1.ConflictException('Bàn giao đã xử lý');
            const owner = await this.proposer(row, db);
            const previous = decode(row.tasks);
            const tasks = await this.validateTransfer(db, previous.map((t) => t.id), row.receiverId, owner);
            if (tasks.some((t, i) => t.assigneeId !== previous[i].assigneeId))
                throw new common_1.ConflictException('Người thực hiện đã thay đổi; cần lập bàn giao mới');
            return {
                id: row.id,
                items: tasks.map((t) => ({
                    id: t.id,
                    title: t.title,
                    assignee: t.assignee,
                    progress: Number(t.progress),
                })),
            };
        });
    }
    async decideHandoff(id, action, reason, actor) {
        reason = this.reason(reason);
        return this.tx(async (db) => {
            const row = await this.proposal(id, actor, db);
            if (action === 'cancel'
                ? actor.id !== row.initiatorId
                : actor.id !== row.receiverId)
                throw new common_1.ForbiddenException('Không được xử lý bàn giao này');
            if (row.state !== 'pending')
                throw new common_1.ConflictException('Bàn giao đã xử lý');
            if (action === 'accept') {
                const owner = await this.proposer(row, db);
                const previous = decode(row.tasks);
                const tasks = await this.validateTransfer(db, previous.map((t) => t.id), row.receiverId, owner);
                if (tasks.some((t, i) => t.assigneeId !== previous[i].assigneeId))
                    throw new common_1.ConflictException('Người thực hiện đã thay đổi; cần lập bàn giao mới');
                await this.move(db, tasks, row.receiverId, row.reason, owner, id);
                for (const task of tasks)
                    await this.audit(db, actor, task, 'handoff.accept', null, {
                        handoffId: id,
                        reason,
                    });
            }
            const state = action === 'accept'
                ? 'accepted'
                : action === 'reject'
                    ? 'rejected'
                    : action === 'cancel'
                        ? 'cancelled'
                        : null;
            if (!state)
                throw new common_1.BadRequestException('Thao tác không hợp lệ');
            await db.query('UPDATE work_handoffs SET state=?,decisionReason=?,decidedAt=NOW() WHERE id=?', [state, reason, id]);
            const reference = decode(row.tasks)[0];
            if (reference)
                await (0, work_collaboration_policy_1.workflowNotice)(db, reference.id, actor.id === row.receiverId ? row.initiatorId : row.receiverId, 'handoff', 'Đề nghị bàn giao đã được xử lý', 'Bàn giao #' + id + ' · ' + state, '/workflow/handoffs', 'handoff:' + id + ':' + state);
            return { id, state };
        });
    }
};
exports.WorkCoordinationService = WorkCoordinationService;
exports.WorkCoordinationService = WorkCoordinationService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeorm_1.DataSource,
        work_service_1.WorkService])
], WorkCoordinationService);
//# sourceMappingURL=work-coordination.service.js.map