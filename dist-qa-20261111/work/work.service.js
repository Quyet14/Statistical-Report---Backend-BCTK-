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
exports.WorkService = void 0;
const work_collaboration_policy_1 = require("./work-collaboration-policy");
const review_delegation_policy_1 = require("./review-delegation-policy");
const work_coordination_policy_1 = require("./work-coordination-policy");
const task_dependencies_1 = require("./task-dependencies");
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const patient_data_policy_1 = require("../common/patient-data-policy");
const work_policy_1 = require("./work-policy");
const decode = (value) => typeof value === 'string' ? JSON.parse(value) : value;
const scalarDay = (value) => value instanceof Date ? (0, work_policy_1.vietnamDay)(value) : value?.slice(0, 10);
let WorkService = class WorkService {
    db;
    timer;
    constructor(db) {
        this.db = db;
    }
    enabled() {
        return process.env.WORK_FOUNDATION_ENABLED === 'true';
    }
    requireFeature() {
        if (!this.enabled())
            throw new common_1.ServiceUnavailableException('Cần cập nhật schema và bật WORK_FOUNDATION_ENABLED trước khi sử dụng');
    }
    onModuleInit() {
        if (this.enabled()) {
            void this.generateDue().catch(() => common_1.Logger.warn('Recurring work generation unavailable; will retry', 'Work'));
            this.timer = setInterval(() => {
                void this.generateDue().catch(() => common_1.Logger.warn('Recurring work generation unavailable; will retry', 'Work'));
            }, 60000);
            this.timer.unref();
        }
    }
    onModuleDestroy() {
        if (this.timer)
            clearInterval(this.timer);
    }
    tx(callback, existing) {
        if (existing)
            return callback(existing);
        return this.db.transaction(async (manager) => {
            await manager.query("SET time_zone = '+07:00'");
            return callback(manager);
        });
    }
    join() {
        return this.enabled() ? 'LEFT JOIN task_operations m ON m.taskId=t.id' : '';
    }
    fields() {
        return this.enabled()
            ? ',m.reviewerId,m.approvalState,m.rejectionReason,m.submittedAt,m.reviewedAt,m.completedAt,m.deletedAt'
            : '';
    }
    async task(id, actor, db = this.db, lock = false, deleted = false) {
        if (lock && actor.role === 'viewer')
            throw new common_1.ForbiddenException('Tài khoản chỉ xem không được thay đổi công việc');
        if (lock)
            await (0, task_dependencies_1.lockDependencyGraph)(db);
        const scope = (0, work_policy_1.workScope)(actor);
        const rows = await db.query('SELECT t.*,u.name assignee,u.departmentId,d.name department ' +
            this.fields() +
            ' FROM tasks t LEFT JOIN users u ON u.id=t.assigneeId LEFT JOIN departments d ON d.id=u.departmentId ' +
            this.join() +
            ' WHERE t.id=? AND ' +
            scope.sql +
            (this.enabled()
                ? deleted
                    ? ' AND m.deletedAt IS NOT NULL'
                    : ' AND m.deletedAt IS NULL'
                : '') +
            (lock ? ' FOR UPDATE' : ''), [id, ...scope.values]);
        if (!rows.length)
            throw new common_1.NotFoundException('Không tìm thấy công việc trong phạm vi của bạn');
        return rows[0];
    }
    async decorate(rows, db = this.db, actor) {
        if (!rows.length)
            return [];
        const ids = rows.map((t) => t.id);
        const items = await db.query('SELECT * FROM task_checklist_items WHERE taskId IN (' +
            ids.map(() => '?').join(',') +
            ') ORDER BY sortOrder,id', ids);
        const steps = (0, work_collaboration_policy_1.collaborationEnabled)()
            ? await db.query('SELECT s.*,u.name reviewerName FROM task_approval_steps s LEFT JOIN users u ON u.id=s.reviewerId WHERE s.taskId IN (' +
                ids.map(() => '?').join(',') +
                ') ORDER BY s.taskId,s.position', ids)
            : [];
        const contributed = new Set();
        if (actor && (0, work_collaboration_policy_1.collaborationEnabled)()) {
            const rows = await db.query('SELECT p.taskId FROM task_participants p JOIN tasks t ON t.id=p.taskId JOIN users owner ON owner.id=t.assigneeId JOIN users member ON member.id=p.userId WHERE p.userId=? AND p.taskId IN (' +
                ids.map(() => '?').join(',') +
                ') AND member.isActive=true AND member.departmentId=owner.departmentId', [actor.id, ...ids]);
            rows.forEach((row) => contributed.add(Number(row.taskId)));
        }
        const delegated = new Set();
        if (actor && (0, review_delegation_policy_1.reviewDelegationEnabled)()) {
            const rule = (0, review_delegation_policy_1.delegatedReviewSql)(actor);
            const matches = await db.query('SELECT t.id FROM tasks t JOIN users u ON u.id=t.assigneeId JOIN task_operations m ON m.taskId=t.id WHERE t.id IN (' +
                ids.map(() => '?').join(',') +
                ') AND (' +
                rule.sql +
                ')', [...ids, ...rule.values]);
            matches.forEach((row) => delegated.add(Number(row.id)));
        }
        return rows.map((t) => ({
            canReview: !!actor &&
                actor.id !== t.assigneeId &&
                ['admin', 'manager', 'leader'].includes(actor.role) &&
                (t.reviewerId === actor.id || delegated.has(Number(t.id))),
            delegatedReview: delegated.has(Number(t.id)),
            isParticipant: contributed.has(Number(t.id)),
            approvalSteps: steps.filter((step) => step.taskId === t.id),
            ...t,
            dueDate: scalarDay(t.dueDate),
            time: scalarDay(t.dueDate),
            departmentName: t.department,
            assignee: t.assignee ?? 'Chưa phân công',
            progress: Number(t.progress),
            locked: t.approvalState === 'submitted' || t.approvalState === 'approved',
            checklist: items
                .filter((i) => i.taskId === t.id)
                .map((i) => ({ ...i, completed: !!i.completed })),
        }));
    }
    async findOne(id, actor, source = this.db) {
        return (await this.decorate([await this.task(id, actor, source)], source, actor))[0];
    }
    async list(actor, assigneeId) {
        const first = await this.page(actor, { assigneeId, limit: 1000 });
        const items = first.items;
        for (let page = 2; items.length < first.total; page++) {
            const next = await this.page(actor, { assigneeId, limit: 1000, page });
            if (!next.items.length)
                break;
            items.push(...next.items);
        }
        return items;
    }
    async page(actor, query = {}) {
        const scope = (0, work_policy_1.workScope)(actor);
        let where = scope.sql;
        const values = [...scope.values];
        const page = Math.max(1, Math.min(100000, Math.floor(Number(query.page) || 1))), limit = Math.min(1000, Math.max(1, Math.floor(Number(query.limit) || 25)));
        if (!Number.isFinite(page) || !Number.isFinite(limit))
            throw new common_1.BadRequestException('Phân trang không hợp lệ');
        if (this.enabled())
            where +=
                query.trash === 'true'
                    ? ' AND m.deletedAt IS NOT NULL'
                    : ' AND m.deletedAt IS NULL';
        if (query.assigneeId) {
            where += ' AND t.assigneeId=?';
            values.push(Number(query.assigneeId));
        }
        if (query.search) {
            where += ' AND (t.title LIKE ? OR u.name LIKE ?)';
            values.push('%' + String(query.search).slice(0, 150) + '%', '%' + String(query.search).slice(0, 150) + '%');
        }
        if (['todo', 'doing', 'done'].includes(query.status)) {
            where += ' AND t.status=?';
            values.push(query.status);
        }
        if (query.approvalState && this.enabled()) {
            where += ' AND m.approvalState=?';
            values.push(query.approvalState);
        }
        if (query.reviewerId && this.enabled()) {
            const rule = Number(query.reviewerId) === actor.id
                ? (0, review_delegation_policy_1.delegatedReviewSql)(actor)
                : { sql: '1=0', values: [] };
            where += ' AND (m.reviewerId=? OR (' + rule.sql + '))';
            values.push(Number(query.reviewerId), ...rule.values);
        }
        if (query.dueFrom) {
            where += ' AND t.dueDate>=?';
            values.push((0, work_policy_1.validDay)(query.dueFrom));
        }
        if (query.dueTo) {
            where += ' AND t.dueDate<=?';
            values.push((0, work_policy_1.validDay)(query.dueTo));
        }
        const from = ' FROM tasks t LEFT JOIN users u ON u.id=t.assigneeId LEFT JOIN departments d ON d.id=u.departmentId ' +
            this.join() +
            ' WHERE ' +
            where;
        const totals = await this.db.query('SELECT COUNT(*) total' + from, values);
        const rows = await this.db.query('SELECT t.*,u.name assignee,u.departmentId,d.name department ' +
            this.fields() +
            from +
            ' ORDER BY t.createdAt DESC,t.id DESC LIMIT ? OFFSET ?', [...values, limit, (page - 1) * limit]);
        return {
            items: await this.decorate(rows, this.db, actor),
            total: Number(totals[0].total),
            page,
            limit,
        };
    }
    async validateAssignment(assigneeId, reviewerId, actor, db = this.db) {
        return this.people(assigneeId, reviewerId, actor, db);
    }
    async people(assigneeId, reviewerId, actor, db) {
        const users = await db.query('SELECT id,name,role,departmentId,isActive FROM users WHERE id=?', [assigneeId]);
        const user = users[0];
        if (!user || !user.isActive || user.role === 'viewer')
            throw new common_1.BadRequestException('Người thực hiện không hợp lệ');
        if (actor.role !== 'admin' &&
            (!['manager', 'leader'].includes(actor.role) ||
                actor.departmentId == null ||
                user.departmentId !== actor.departmentId))
            throw new common_1.ForbiddenException('Chỉ được giao việc trong khoa của mình');
        if (actor.role === 'leader') {
            const rows = await db.query('SELECT 1 FROM organization_members om JOIN organization_teams og ON og.id=om.teamId WHERE om.userId=? AND og.leaderId=? AND og.departmentId=? AND og.active=true', [user.id, actor.id, actor.departmentId]);
            if (user.id !== actor.id && !rows.length)
                throw new common_1.ForbiddenException('Chỉ được giao việc cho thành viên nhóm của mình');
        }
        if (reviewerId) {
            const reviewers = await db.query('SELECT id,role,departmentId,isActive FROM users WHERE id=?', [reviewerId]);
            const r = reviewers[0];
            if (!r ||
                !r.isActive ||
                !['admin', 'manager', 'leader'].includes(r.role) ||
                r.id === user.id ||
                (r.role !== 'admin' &&
                    (user.departmentId == null || r.departmentId !== user.departmentId)))
                throw new common_1.BadRequestException('Người duyệt phải là quản lý hợp lệ và khác người thực hiện');
        }
        if (reviewerId) {
            const [reviewer] = await db.query('SELECT role FROM users WHERE id=?', [
                reviewerId,
            ]);
            if (reviewer?.role === 'leader') {
                const teams = await db.query('SELECT 1 FROM organization_teams og JOIN organization_members om ON om.teamId=og.id WHERE og.leaderId=? AND om.userId=? AND og.active=true AND og.departmentId=?', [reviewerId, user.id, user.departmentId]);
                if (!teams.length)
                    throw new common_1.BadRequestException('Người duyệt không quản lý nhóm của người thực hiện');
            }
        }
        return user;
    }
    async audit(db, actor, action, task, before = null, after = null) {
        if ([
            'create',
            'update',
            'approve',
            'reject',
            'submit',
            'checklist.update',
            'checklist.add',
            'reopen',
        ].includes(action)) {
            const owner = task.assigneeId ?? after?.assigneeId ?? actor.id;
            if (owner)
                await db.query('INSERT INTO task_logs(taskId,userId,logDate,status) VALUES(?,?,?,?)', [
                    task.id,
                    owner,
                    (0, work_policy_1.vietnamDay)(),
                    action === 'approve' || after?.status === 'done'
                        ? 'done'
                        : 'pending',
                ]);
        }
        if (!this.enabled())
            return;
        await db.query('INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,beforeData,afterData) VALUES(?,?,?,?,?,?,?,?,?)', [
            actor.id || null,
            actor.name ?? (actor.id ? 'Tài khoản ' + actor.id : 'Hệ thống'),
            task.departmentId ?? null,
            action.startsWith('template.') ? 'template' : 'task',
            task.id,
            action,
            task.title ?? '',
            before ? JSON.stringify(before) : null,
            after ? JSON.stringify(after) : null,
        ]);
    }
    async metadata(db, id) {
        if (this.enabled())
            await db.query('INSERT IGNORE INTO task_operations(taskId) VALUES(?)', [
                id,
            ]);
    }
    async insert(db, dto, actor) {
        if (!['admin', 'manager', 'leader'].includes(actor.role))
            throw new common_1.ForbiddenException('Không được giao công việc');
        if (dto.reviewerId)
            this.requireFeature();
        const user = await this.people(Number(dto.assigneeId), dto.reviewerId, actor, db);
        const title = String(dto.title ?? '').trim();
        if (!title || title.length > 255)
            throw new common_1.BadRequestException('Tiêu đề cần từ 1 đến 255 ký tự');
        const titleEn = String(dto.titleEn ?? '').trim();
        if (titleEn.length > 255)
            throw new common_1.BadRequestException('Tiêu đề tiếng Anh không hợp lệ');
        (0, patient_data_policy_1.assertOperationalText)(titleEn);
        const due = dto.dueDate ? (0, work_policy_1.validDay)(dto.dueDate) : null;
        if (titleEn && process.env.BILINGUAL_CONTENT_ENABLED !== 'true')
            throw new common_1.ServiceUnavailableException('Trường tiếng Anh chưa được bật trên máy chủ');
        const result = titleEn
            ? await db.query('INSERT INTO tasks(title,titleEn,assigneeId,createdById,dueDate,priority,isRecurring,status,progress,createdAt) VALUES(?,?,?,?,?,?,?,?,?,NOW())', [
                title,
                titleEn,
                user.id,
                actor.id,
                due,
                dto.priority ?? 'medium',
                !!dto.isRecurring,
                'todo',
                0,
            ])
            : await db.query('INSERT INTO tasks(title,assigneeId,createdById,dueDate,priority,isRecurring,status,progress,createdAt) VALUES(?,?,?,?,?,?,?, ?,NOW())', [
                title,
                user.id,
                actor.id,
                due,
                dto.priority ?? 'medium',
                !!dto.isRecurring,
                'todo',
                0,
            ]);
        const id = Number(result.insertId);
        const checklist = Array.isArray(dto.checklist) ? dto.checklist : [];
        const checklistEn = Array.isArray(dto.checklistEn)
            ? dto.checklistEn
            : [];
        if (checklist.length > 100)
            throw new common_1.BadRequestException('Tối đa 100 mục checklist');
        if (checklistEn.length && checklistEn.length !== checklist.length)
            throw new common_1.BadRequestException('Danh sách tiếng Anh checklist phải khớp thứ tự các mục tiếng Việt');
        for (let i = 0; i < checklist.length; i++) {
            const item = String(checklist[i]).trim();
            const itemEn = String(checklistEn[i] ?? '').trim();
            if (!item || item.length > 255)
                throw new common_1.BadRequestException('Mục checklist không hợp lệ');
            if (itemEn.length > 255)
                throw new common_1.BadRequestException('Mục checklist tiếng Anh không hợp lệ');
            if (itemEn && process.env.BILINGUAL_CONTENT_ENABLED !== 'true')
                throw new common_1.ServiceUnavailableException('Trường tiếng Anh chưa được bật trên máy chủ');
            (0, patient_data_policy_1.assertOperationalText)(item);
            (0, patient_data_policy_1.assertOperationalText)(itemEn);
            if (itemEn) {
                await db.query('INSERT INTO task_checklist_items(taskId,title,titleEn,completed,sortOrder,createdAt) VALUES(?,?,?,false,?,NOW())', [id, item, itemEn, i]);
            }
            else {
                await db.query('INSERT INTO task_checklist_items(taskId,title,completed,sortOrder,createdAt) VALUES(?,?,false,?,NOW())', [id, item, i]);
            }
        }
        await this.metadata(db, id);
        if (this.enabled() && dto.reviewerId)
            await db.query('UPDATE task_operations SET reviewerId=? WHERE taskId=?', [
                dto.reviewerId,
                id,
            ]);
        await this.audit(db, actor, 'create', { id, title, departmentId: user.departmentId }, null, { assigneeId: user.id, dueDate: due, reviewerId: dto.reviewerId ?? null });
        return id;
    }
    async create(dto, actor) {
        const id = await this.tx((db) => this.insert(db, dto, actor));
        return this.findOne(id, actor);
    }
    async update(id, dto, actor) {
        if (dto.reviewerId !== undefined)
            throw new common_1.BadRequestException('Dùng thao tác đặt người duyệt riêng');
        await this.tx(async (db) => {
            const task = await this.task(id, actor, db, true);
            if (task.locked || ['submitted', 'approved'].includes(task.approvalState))
                throw new common_1.BadRequestException('Công việc đã khóa; cần người duyệt mở lại');
            const manage = actor.role === 'admin' || task.createdById === actor.id;
            const next = { ...task };
            const changed = {};
            for (const key of [
                'title',
                'titleEn',
                'assigneeId',
                'dueDate',
                'priority',
                'isRecurring',
            ])
                if (dto[key] !== undefined &&
                    String(dto[key] ?? '') !==
                        String(key === 'dueDate'
                            ? (scalarDay(task[key]) ?? '')
                            : (task[key] ?? ''))) {
                    if (!manage)
                        throw new common_1.ForbiddenException('Chỉ người giao hoặc admin được đổi thông tin công việc');
                    changed[key] = dto[key];
                }
            if (changed.assigneeId && (0, work_coordination_policy_1.coordinationEnabled)())
                throw new common_1.BadRequestException('Dùng thao tác chuyển việc kèm lý do để thay đổi người thực hiện');
            if (changed.assigneeId)
                await this.people(changed.assigneeId, task.reviewerId, actor, db);
            if (changed.title !== undefined) {
                changed.title = String(changed.title).trim();
                if (!changed.title || changed.title.length > 255)
                    throw new common_1.BadRequestException('Tiêu đề không hợp lệ');
            }
            if (changed.titleEn !== undefined) {
                changed.titleEn = String(changed.titleEn ?? '').trim() || null;
                if (changed.titleEn && changed.titleEn.length > 255)
                    throw new common_1.BadRequestException('Tiêu đề tiếng Anh không hợp lệ');
                (0, patient_data_policy_1.assertOperationalText)(changed.titleEn ?? '');
                if (changed.titleEn &&
                    process.env.BILINGUAL_CONTENT_ENABLED !== 'true')
                    throw new common_1.ServiceUnavailableException('Trường tiếng Anh chưa được bật trên máy chủ');
                if (!changed.titleEn &&
                    process.env.BILINGUAL_CONTENT_ENABLED !== 'true')
                    delete changed.titleEn;
            }
            if (changed.dueDate !== undefined)
                changed.dueDate = (0, work_policy_1.validDay)(changed.dueDate);
            Object.assign(next, changed);
            if (dto.progress !== undefined)
                next.progress = Math.max(0, Math.min(100, Math.round(dto.progress)));
            if (dto.status !== undefined)
                next.status = dto.status;
            if (next.status === 'doing' ||
                next.status === 'done' ||
                next.progress > Number(task.progress))
                await (0, task_dependencies_1.assertDependenciesComplete)(db, id);
            if (next.status === 'done' || next.progress === 100) {
                await (0, work_collaboration_policy_1.assertTypedFieldsComplete)(db, id);
                if (task.reviewerId) {
                    if (actor.id !== task.assigneeId)
                        throw new common_1.ForbiddenException('Chỉ người thực hiện được gửi duyệt');
                    const rows = await db.query('SELECT COUNT(*) remaining FROM task_checklist_items WHERE taskId=? AND completed=false', [id]);
                    if (Number(rows[0].remaining))
                        throw new common_1.BadRequestException('Cần hoàn thành checklist trước khi gửi duyệt');
                    next.status = 'doing';
                    next.progress = 100;
                    await (0, work_collaboration_policy_1.prepareSubmission)(db, id);
                    await db.query("UPDATE task_operations SET approvalState='submitted',submittedAt=NOW(),rejectionReason=NULL WHERE taskId=?", [id]);
                }
                else {
                    next.status = 'done';
                    next.progress = 100;
                }
            }
            else if (next.status === 'todo') {
                next.progress = 0;
            }
            else if (next.progress > 0) {
                next.status = 'doing';
            }
            if (task.status === 'done' && next.status !== 'done')
                await (0, task_dependencies_1.assertDependentsNotStarted)(db, id);
            if (next.status !== 'todo' || next.progress > Number(task.progress))
                await (0, work_coordination_policy_1.assertNotReturned)(db, id);
            if (next.status === 'done' || next.progress === 100 || changed.assigneeId)
                await (0, work_coordination_policy_1.closeTimers)(db, id);
            if (changed.titleEn !== undefined &&
                process.env.BILINGUAL_CONTENT_ENABLED === 'true') {
                await db.query('UPDATE tasks SET title=?,titleEn=?,assigneeId=?,dueDate=?,priority=?,isRecurring=?,status=?,progress=? WHERE id=?', [
                    next.title,
                    changed.titleEn,
                    next.assigneeId,
                    scalarDay(next.dueDate) ?? null,
                    next.priority,
                    !!next.isRecurring,
                    next.status,
                    next.progress,
                    id,
                ]);
            }
            else {
                await db.query('UPDATE tasks SET title=?,assigneeId=?,dueDate=?,priority=?,isRecurring=?,status=?,progress=? WHERE id=?', [
                    next.title,
                    next.assigneeId,
                    scalarDay(next.dueDate) ?? null,
                    next.priority,
                    !!next.isRecurring,
                    next.status,
                    next.progress,
                    id,
                ]);
            }
            if (this.enabled())
                await db.query('UPDATE task_operations SET completedAt=? WHERE taskId=?', [next.status === 'done' ? (0, work_policy_1.vietnamTimestamp)() : null, id]);
            await this.audit(db, actor, task.reviewerId && next.progress === 100 ? 'submit' : 'update', task, {
                status: task.status,
                progress: task.progress,
                ...Object.fromEntries(Object.keys(changed).map((k) => [k, task[k]])),
            }, { status: next.status, progress: next.progress, ...changed });
        });
        return this.findOne(id, actor);
    }
    async checklist(taskId, itemId, dto, actor, existing) {
        await this.tx(async (db) => {
            const task = await this.task(taskId, actor, db, true);
            if (['submitted', 'approved'].includes(task.approvalState))
                throw new common_1.BadRequestException('Checklist đã khóa');
            if (actor.id !== task.assigneeId &&
                actor.role !== 'admin' &&
                task.createdById !== actor.id &&
                !(await (0, work_collaboration_policy_1.isContributor)(db, taskId, actor.id)))
                throw new common_1.ForbiddenException('Không được sửa checklist');
            if (dto.completed === true)
                await (0, task_dependencies_1.assertDependenciesComplete)(db, taskId);
            await (0, work_coordination_policy_1.assertNotReturned)(db, taskId);
            let previousItem = null;
            if (itemId) {
                const rows = await db.query('SELECT * FROM task_checklist_items WHERE id=? AND taskId=?', [itemId, taskId]);
                if (!rows.length)
                    throw new common_1.NotFoundException('Không tìm thấy mục');
                previousItem = rows[0];
                if (dto.title !== undefined) {
                    if (!String(dto.title).trim())
                        throw new common_1.BadRequestException('Tiêu đề trống');
                    (0, patient_data_policy_1.assertOperationalText)(String(dto.title));
                    await db.query('UPDATE task_checklist_items SET title=? WHERE id=?', [
                        String(dto.title).trim(),
                        itemId,
                    ]);
                }
                if (dto.titleEn !== undefined) {
                    const titleEn = String(dto.titleEn ?? '').trim();
                    if (titleEn.length > 255)
                        throw new common_1.BadRequestException('Mục checklist tiếng Anh không hợp lệ');
                    (0, patient_data_policy_1.assertOperationalText)(titleEn);
                    if (titleEn && process.env.BILINGUAL_CONTENT_ENABLED !== 'true')
                        throw new common_1.ServiceUnavailableException('Trường tiếng Anh chưa được bật trên máy chủ');
                    if (process.env.BILINGUAL_CONTENT_ENABLED === 'true')
                        await db.query('UPDATE task_checklist_items SET titleEn=? WHERE id=?', [titleEn || null, itemId]);
                }
                await (0, work_collaboration_policy_1.applyFieldValue)(db, rows[0], dto, actor.id, actor.role);
                if (dto.completed !== undefined)
                    await db.query('UPDATE task_checklist_items SET completed=?,completedAt=? WHERE id=?', [dto.completed, dto.completed ? (0, work_policy_1.vietnamTimestamp)() : null, itemId]);
            }
            else {
                const title = String(dto.title ?? '').trim();
                if (!title || title.length > 255)
                    throw new common_1.BadRequestException('Mục checklist không hợp lệ');
                (0, patient_data_policy_1.assertOperationalText)(title);
                const titleEn = String(dto.titleEn ?? '').trim();
                if (titleEn.length > 255)
                    throw new common_1.BadRequestException('Mục checklist tiếng Anh không hợp lệ');
                if (titleEn && process.env.BILINGUAL_CONTENT_ENABLED !== 'true')
                    throw new common_1.ServiceUnavailableException('Trường tiếng Anh chưa được bật trên máy chủ');
                (0, patient_data_policy_1.assertOperationalText)(titleEn);
                const rows = await db.query('SELECT COALESCE(MAX(sortOrder),-1)+1 position,COUNT(*) total FROM task_checklist_items WHERE taskId=?', [taskId]);
                if (Number(rows[0].total) >= 100)
                    throw new common_1.BadRequestException('Tối đa 100 mục');
                if (titleEn) {
                    await db.query('INSERT INTO task_checklist_items(taskId,title,titleEn,completed,sortOrder,createdAt) VALUES(?,?,?,false,?,NOW())', [taskId, title, titleEn, rows[0].position]);
                }
                else {
                    await db.query('INSERT INTO task_checklist_items(taskId,title,completed,sortOrder,createdAt) VALUES(?,?,false,?,NOW())', [taskId, title, rows[0].position]);
                }
            }
            const count = await db.query('SELECT COUNT(*) total,SUM(completed=true) completed FROM task_checklist_items WHERE taskId=?', [taskId]);
            const progress = Number(count[0].total)
                ? Math.round((Number(count[0].completed) * 100) / Number(count[0].total))
                : 0;
            const status = progress === 100 && !task.reviewerId
                ? 'done'
                : progress
                    ? 'doing'
                    : 'todo';
            if (progress > 0)
                await (0, task_dependencies_1.assertDependenciesComplete)(db, taskId);
            if (task.status === 'done' && status !== 'done')
                await (0, task_dependencies_1.assertDependentsNotStarted)(db, taskId);
            if (progress === 100) {
                await (0, work_collaboration_policy_1.assertTypedFieldsComplete)(db, taskId);
                await (0, work_coordination_policy_1.closeTimers)(db, taskId);
            }
            await db.query('UPDATE tasks SET progress=?,status=? WHERE id=?', [
                progress,
                status,
                taskId,
            ]);
            if (progress === 100 && task.reviewerId && task.assigneeId === actor.id)
                await (0, work_collaboration_policy_1.prepareSubmission)(db, taskId);
            if (this.enabled())
                await db.query("UPDATE task_operations SET approvalState=CASE WHEN ?=100 AND reviewerId IS NOT NULL AND ?=? THEN 'submitted' ELSE 'draft' END,submittedAt=CASE WHEN ?=100 AND reviewerId IS NOT NULL AND ?=? THEN NOW() ELSE NULL END,completedAt=? WHERE taskId=?", [
                    progress,
                    task.assigneeId,
                    actor.id,
                    progress,
                    task.assigneeId,
                    actor.id,
                    status === 'done' ? (0, work_policy_1.vietnamTimestamp)() : null,
                    taskId,
                ]);
            await this.audit(db, actor, itemId ? 'checklist.update' : 'checklist.add', task, previousItem
                ? {
                    itemId: previousItem.id,
                    title: previousItem.title,
                    completed: !!previousItem.completed,
                    numberValue: previousItem.numberValue ?? null,
                    signedById: previousItem.signedById ?? null,
                }
                : null, {
                itemId: itemId ?? null,
                completed: dto.completed ?? false,
                progress,
                numberValue: dto.value ?? null,
                source: dto.source === 'offline' ? 'offline' : 'online',
                signedById: dto.sign === true ? actor.id : null,
                title: dto.title ?? null,
            });
        }, existing);
        return this.findOne(taskId, actor, existing ?? this.db);
    }
    async configureReview(id, reviewerId, actor) {
        this.requireFeature();
        await this.tx(async (db) => {
            const task = await this.task(id, actor, db, true);
            if (actor.role !== 'admin' && task.createdById !== actor.id)
                throw new common_1.ForbiddenException('Chỉ người giao hoặc admin được đặt người duyệt');
            if (['submitted', 'approved'].includes(task.approvalState))
                throw new common_1.BadRequestException('Công việc đang khóa');
            await (0, work_collaboration_policy_1.assertIndependentReviewer)(db, id, reviewerId);
            if ((0, work_collaboration_policy_1.collaborationEnabled)()) {
                const steps = await db.query('SELECT taskId FROM task_approval_steps WHERE taskId=?', [id]);
                if (steps.length &&
                    (task.status !== 'todo' || Number(task.progress) !== 0))
                    throw new common_1.BadRequestException('Đưa công việc về chưa bắt đầu trước khi đổi quy trình duyệt');
                await db.query('DELETE FROM task_approval_steps WHERE taskId=?', [id]);
            }
            await this.people(task.assigneeId, reviewerId, actor, db);
            await this.metadata(db, id);
            await db.query("UPDATE task_operations SET reviewerId=?,approvalState='draft',completedAt=CASE WHEN ? IS NOT NULL THEN NULL ELSE completedAt END WHERE taskId=?", [reviewerId ?? null, reviewerId ?? null, id]);
            if (reviewerId && task.status === 'done')
                await (0, task_dependencies_1.assertDependentsNotStarted)(db, id);
            if (reviewerId && task.status === 'done')
                await db.query("UPDATE tasks SET status='doing' WHERE id=?", [id]);
            await this.audit(db, actor, 'review.configure', task, { reviewerId: task.reviewerId }, { reviewerId: reviewerId ?? null });
        });
        return this.findOne(id, actor);
    }
    async review(id, action, reason, actor) {
        this.requireFeature();
        await this.tx(async (db) => {
            const task = await this.task(id, actor, db, true);
            const delegated = ['approve', 'reject'].includes(action) &&
                task.reviewerId !== actor.id &&
                (await (0, review_delegation_policy_1.canReviewForOwner)(db, id, actor));
            (0, work_policy_1.reviewAction)(delegated ? { ...task, reviewerId: actor.id } : task, actor, action, reason);
            if (action === 'approve' || action === 'reject') {
                await (0, work_collaboration_policy_1.assertIndependentReviewer)(db, id, actor.id);
                await (0, work_collaboration_policy_1.assertIndependentReviewer)(db, id, task.reviewerId);
            }
            if (action === 'submit' || action === 'approve') {
                await (0, work_collaboration_policy_1.assertTypedFieldsComplete)(db, id);
                await (0, work_coordination_policy_1.assertNotReturned)(db, id);
                await (0, work_coordination_policy_1.closeTimers)(db, id);
            }
            if (action === 'submit' || action === 'approve')
                await (0, task_dependencies_1.assertDependenciesComplete)(db, id);
            if (action === 'reopen')
                await (0, task_dependencies_1.assertDependentsNotStarted)(db, id);
            await this.metadata(db, id);
            const nextStage = await (0, work_collaboration_policy_1.advanceApproval)(db, task, actor.id, action, reason);
            if (action === 'submit') {
                await (0, work_collaboration_policy_1.prepareSubmission)(db, id);
                const rows = await db.query('SELECT COUNT(*) remaining FROM task_checklist_items WHERE taskId=? AND completed=false', [id]);
                if (Number(rows[0].remaining) || task.progress < 100)
                    throw new common_1.BadRequestException('Cần hoàn thành toàn bộ công việc trước khi gửi duyệt');
                await db.query("UPDATE task_operations SET approvalState='submitted',submittedAt=NOW(),rejectionReason=NULL WHERE taskId=?", [id]);
            }
            if (action === 'approve' && !nextStage) {
                await db.query("UPDATE tasks SET status='done',progress=100 WHERE id=?", [id]);
                await db.query("UPDATE task_operations SET approvalState='approved',reviewedAt=NOW(),completedAt=NOW(),rejectionReason=NULL WHERE taskId=?", [id]);
            }
            if (action === 'reject') {
                await db.query("UPDATE tasks SET status='doing' WHERE id=?", [id]);
                await db.query("UPDATE task_operations SET approvalState='rejected',reviewedAt=NOW(),completedAt=NULL,rejectionReason=? WHERE taskId=?", [String(reason).trim().slice(0, 1000), id]);
            }
            if (action === 'reopen') {
                await db.query("UPDATE tasks SET status='doing',progress=LEAST(progress,99) WHERE id=?", [id]);
                await db.query("UPDATE task_operations SET approvalState='draft',submittedAt=NULL,reviewedAt=NULL,completedAt=NULL WHERE taskId=?", [id]);
            }
            await this.audit(db, actor, action, task, { approvalState: task.approvalState }, {
                reason: reason?.trim().slice(0, 1000) ?? null,
                delegatedFor: delegated ? task.reviewerId : null,
            });
        });
        return this.findOne(id, actor);
    }
    async remove(id, actor) {
        await this.tx(async (db) => {
            const task = await this.task(id, actor, db, true);
            if (actor.role !== 'admin' && task.createdById !== actor.id)
                throw new common_1.ForbiddenException('Chỉ người giao hoặc admin được xóa');
            if (!this.enabled())
                throw new common_1.ServiceUnavailableException('Cần cập nhật schema để xóa an toàn qua thùng rác');
            await (0, task_dependencies_1.assertDependentsNotStarted)(db, id);
            await (0, work_coordination_policy_1.closeTimers)(db, id);
            await this.metadata(db, id);
            await db.query('UPDATE task_operations SET deletedAt=NOW() WHERE taskId=?', [id]);
            await this.audit(db, actor, 'delete', task, { status: task.status }, null);
        });
        return { deleted: true };
    }
    async restore(id, actor) {
        this.requireFeature();
        await this.tx(async (db) => {
            const task = await this.task(id, actor, db, true, true);
            if (actor.role !== 'admin' && task.createdById !== actor.id)
                throw new common_1.ForbiddenException('Không được khôi phục');
            if (task.status !== 'todo' || Number(task.progress) > 0)
                await (0, task_dependencies_1.assertDependenciesComplete)(db, id);
            await db.query('UPDATE task_operations SET deletedAt=NULL WHERE taskId=?', [id]);
            await this.audit(db, actor, 'restore', task);
        });
        return this.findOne(id, actor);
    }
    async activity(actor, query) {
        this.requireFeature();
        if (!['admin', 'manager'].includes(actor.role))
            throw new common_1.ForbiddenException('Không được đọc nhật ký quản lý');
        const values = [];
        let where = '1=1';
        if (actor.role !== 'admin') {
            where = 'departmentId=?';
            values.push(actor.departmentId ?? -1);
        }
        if (query.entityId) {
            where += ' AND entityId=?';
            values.push(Number(query.entityId));
        }
        const page = Math.max(1, Math.min(100000, Math.floor(Number(query.page) || 1))), limit = 25;
        const count = await this.db.query('SELECT COUNT(*) total FROM audit_events WHERE ' + where, values);
        const rows = await this.db.query("SELECT *,DATE_FORMAT(createdAt,'%Y-%m-%dT%H:%i:%s+07:00') createdAt FROM audit_events WHERE " +
            where +
            ' ORDER BY id DESC LIMIT ? OFFSET ?', [...values, limit, (page - 1) * limit]);
        return {
            items: rows.map((row) => ({
                ...row,
                beforeData: decode(row.beforeData),
                afterData: decode(row.afterData),
            })),
            total: Number(count[0].total),
            page,
            limit,
        };
    }
    async lookups(actor) {
        if (!['admin', 'manager', 'leader'].includes(actor.role))
            throw new common_1.ForbiddenException();
        const scope = (0, work_policy_1.workScope)(actor);
        const assignees = await this.db.query("SELECT u.id,u.name,u.role,u.departmentId FROM users u WHERE u.isActive=true AND u.role<>'viewer' AND " +
            scope.sql.replaceAll('t.assigneeId', 'u.id') +
            ' ORDER BY u.name', scope.values);
        const reviewers = await this.db.query("SELECT id,name,role,departmentId FROM users WHERE isActive=true AND role IN ('admin','manager','leader')" +
            (actor.role === 'admin'
                ? ''
                : " AND (role='admin' OR departmentId=?)") +
            ' ORDER BY name', actor.role === 'admin' ? [] : [actor.departmentId ?? -1]);
        return { assignees, reviewers };
    }
    async templates(actor) {
        this.requireFeature();
        if (!['admin', 'manager', 'leader'].includes(actor.role))
            throw new common_1.ForbiddenException('Không được đọc mẫu');
        const rows = await this.db.query('SELECT * FROM task_templates' +
            (actor.role === 'admin'
                ? ''
                : actor.role === 'leader'
                    ? ' WHERE departmentId=? AND createdById=?'
                    : ' WHERE departmentId=?') +
            ' ORDER BY id DESC', actor.role === 'admin'
            ? []
            : actor.role === 'leader'
                ? [actor.departmentId ?? -1, actor.id]
                : [actor.departmentId ?? -1]);
        return rows.map((r) => ({
            ...r,
            checklist: decode(r.checklist),
            active: !!r.active,
            nextRun: scalarDay(r.nextRun),
            anchorDate: scalarDay(r.anchorDate),
        }));
    }
    async saveTemplate(id, dto, actor) {
        this.requireFeature();
        if (!['admin', 'manager', 'leader'].includes(actor.role))
            throw new common_1.ForbiddenException('Không được sửa mẫu');
        return this.tx(async (db) => {
            let old;
            if (id) {
                const rows = await db.query('SELECT * FROM task_templates WHERE id=? FOR UPDATE', [id]);
                old = rows[0];
                if (!old ||
                    (actor.role !== 'admin' &&
                        (old.departmentId !== actor.departmentId ||
                            (actor.role === 'leader' && old.createdById !== actor.id))))
                    throw new common_1.NotFoundException('Không tìm thấy mẫu');
            }
            const user = await this.people(dto.assigneeId, dto.reviewerId, actor, db);
            const start = (0, work_policy_1.validDay)(dto.startDate);
            const changedSchedule = !old || start !== scalarDay(old.anchorDate);
            if (changedSchedule && start < (0, work_policy_1.vietnamDay)())
                throw new common_1.BadRequestException('Ngày bắt đầu mới không được ở quá khứ');
            if (!id && start < (0, work_policy_1.vietnamDay)())
                throw new common_1.BadRequestException('Ngày bắt đầu không được ở quá khứ');
            (0, work_policy_1.nextOccurrence)(start, dto.cadence, start);
            const checklist = (dto.checklist ?? [])
                .map((s) => s.trim())
                .filter(Boolean);
            (0, patient_data_policy_1.assertOperationalText)(dto.title, ...checklist);
            if (!dto.title?.trim() ||
                dto.title.length > 255 ||
                checklist.length > 100 ||
                checklist.some((s) => s.length > 255))
                throw new common_1.BadRequestException('Mẫu checklist không hợp lệ');
            const version = Number(old?.version ?? 0) + 1;
            const values = [
                dto.title.trim(),
                user.id,
                actor.id,
                user.departmentId ?? null,
                dto.reviewerId ?? null,
                dto.priority ?? 'medium',
                dto.cadence,
                start,
                old && !changedSchedule ? scalarDay(old.nextRun) : start,
                dto.active !== false,
                version,
                JSON.stringify(checklist),
            ];
            if (id)
                await db.query('UPDATE task_templates SET title=?,assigneeId=?,createdById=?,departmentId=?,reviewerId=?,priority=?,cadence=?,anchorDate=?,nextRun=?,active=?,version=?,checklist=? WHERE id=?', [...values, id]);
            else {
                const r = await db.query('INSERT INTO task_templates(title,assigneeId,createdById,departmentId,reviewerId,priority,cadence,anchorDate,nextRun,active,version,checklist) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)', values);
                id = Number(r.insertId);
            }
            await db.query('INSERT INTO task_template_versions(templateId,version,snapshot) VALUES(?,?,?)', [id, version, JSON.stringify({ ...dto, checklist })]);
            await this.audit(db, actor, old ? 'template.update' : 'template.create', { id, title: dto.title, departmentId: user.departmentId }, old ? { version: old.version } : null, { version });
            return { id, version };
        });
    }
    async generateDue(actor) {
        this.requireFeature();
        if (actor && !['admin', 'manager', 'leader'].includes(actor.role))
            throw new common_1.ForbiddenException();
        const today = (0, work_policy_1.vietnamDay)();
        const rows = await this.db.query('SELECT id FROM task_templates WHERE active=true AND nextRun<=?' +
            (actor && actor.role === 'leader'
                ? ' AND departmentId=? AND createdById=?'
                : actor && actor.role !== 'admin'
                    ? ' AND departmentId=?'
                    : '') +
            ' ORDER BY nextRun,id LIMIT 100', actor?.role === 'leader'
            ? [today, actor.departmentId ?? -1, actor.id]
            : actor && actor.role !== 'admin'
                ? [today, actor.departmentId ?? -1]
                : [today]);
        let generated = 0;
        for (const row of rows)
            await this.tx(async (db) => {
                const locked = await db.query('SELECT * FROM task_templates WHERE id=? FOR UPDATE', [row.id]);
                const template = locked[0];
                if (!template ||
                    !template.active ||
                    scalarDay(template.nextRun) > today)
                    return;
                const day = scalarDay(template.nextRun);
                const existing = await db.query('SELECT taskId FROM task_occurrences WHERE templateId=? AND occurrenceDate=?', [template.id, day]);
                if (!existing.length) {
                    const creators = await db.query('SELECT id,name,role,departmentId,isActive FROM users WHERE id=?', [template.createdById]);
                    const owner = creators[0];
                    if (!owner?.isActive ||
                        !['admin', 'manager', 'leader'].includes(owner.role)) {
                        await db.query('UPDATE task_templates SET active=false,lastError=? WHERE id=?', ['Người tạo không còn quyền quản lý', template.id]);
                        return;
                    }
                    try {
                        await this.people(template.assigneeId, template.reviewerId ?? undefined, owner, db);
                    }
                    catch {
                        await db.query('UPDATE task_templates SET active=false,lastError=? WHERE id=?', [
                            'Người thực hiện hoặc người duyệt không còn hợp lệ',
                            template.id,
                        ]);
                        return;
                    }
                    const taskId = await this.insert(db, {
                        ...template,
                        dueDate: day,
                        checklist: decode(template.checklist),
                        isRecurring: true,
                    }, owner);
                    await db.query('INSERT INTO task_occurrences(templateId,occurrenceDate,taskId,templateVersion) VALUES(?,?,?,?)', [template.id, day, taskId, template.version]);
                    generated++;
                }
                await db.query('UPDATE task_templates SET nextRun=?,lastError=NULL WHERE id=?', [
                    (0, work_policy_1.nextOccurrence)(day, template.cadence, scalarDay(template.anchorDate)),
                    template.id,
                ]);
            });
        return { generated };
    }
};
exports.WorkService = WorkService;
exports.WorkService = WorkService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeorm_1.DataSource])
], WorkService);
//# sourceMappingURL=work.service.js.map