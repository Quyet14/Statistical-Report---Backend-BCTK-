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
exports.AdvancedOperationsService = void 0;
exports.validateAdvancedPayload = validateAdvancedPayload;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const patient_data_policy_1 = require("../common/patient-data-policy");
const shift_scheduling_1 = require("./shift-scheduling");
const advanced_operations_dto_1 = require("./advanced-operations.dto");
const decode = (value) => typeof value === 'string' ? JSON.parse(value) : value;
const text = (value) => typeof value === 'string' ? value.trim() : '';
const isRecord = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
function databaseRows(value) {
    if (!Array.isArray(value))
        throw new common_1.InternalServerErrorException('Unexpected database result');
    return value.map((row) => {
        if (!isRecord(row))
            throw new common_1.InternalServerErrorException('Unexpected database row');
        return row;
    });
}
function databaseNumber(value) {
    const parsed = Number(value);
    if (!Number.isSafeInteger(parsed) || parsed < 0)
        throw new common_1.InternalServerErrorException('Unexpected numeric database value');
    return parsed;
}
function databaseAffectedRows(value) {
    if (!isRecord(value))
        throw new common_1.InternalServerErrorException('Unexpected database result');
    return databaseNumber(value.affectedRows);
}
function databaseDate(value) {
    if (value instanceof Date && !Number.isNaN(value.getTime()))
        return value.toISOString();
    if (typeof value === 'string')
        return value;
    throw new common_1.InternalServerErrorException('Unexpected date database value');
}
const validDateTime = (value) => typeof value === 'string' &&
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value) &&
    !Number.isNaN(Date.parse(value));
const validDateOnly = (value) => {
    if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value))
        return false;
    const date = new Date(`${value}T00:00:00Z`);
    return (!Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value);
};
function assertTextValues(value) {
    if (typeof value === 'string') {
        (0, patient_data_policy_1.assertOperationalText)(value);
    }
    else if (Array.isArray(value)) {
        value.forEach(assertTextValues);
    }
    else if (value && typeof value === 'object') {
        Object.values(value).forEach(assertTextValues);
    }
}
function validateAdvancedPayload(kind, payload) {
    const invalid = (message) => {
        throw new common_1.BadRequestException(message);
    };
    const requiredText = (key, min = 1, max = 4000) => {
        const value = text(payload[key]);
        if (value.length < min || value.length > max)
            invalid(`Trường ${key} phải có từ ${min} đến ${max} ký tự`);
        return value;
    };
    if (Buffer.byteLength(JSON.stringify(payload), 'utf8') > 30000)
        invalid('Nội dung vượt quá giới hạn 30 KB');
    switch (kind) {
        case 'sop':
            requiredText('content', 10);
            if (payload.contentEn !== undefined)
                requiredText('contentEn', 0);
            break;
        case 'shift': {
            if (!validDateTime(payload.startsAt) || !validDateTime(payload.endsAt))
                invalid('Ca trực cần thời gian bắt đầu và kết thúc hợp lệ');
            if (Date.parse(String(payload.endsAt)) <=
                Date.parse(String(payload.startsAt)))
                invalid('Thời gian kết thúc phải sau thời gian bắt đầu');
            requiredText('shiftType', 1, 80);
            const repeat = payload.repeat ?? 'none';
            if (typeof repeat !== 'string' ||
                !['none', 'daily', 'weekly', 'monthly'].includes(repeat))
                invalid('Chu kỳ lặp ca không hợp lệ');
            if (repeat !== 'none') {
                if (!validDateOnly(payload.repeatUntil))
                    invalid('Ca lặp cần có ngày kết thúc hợp lệ');
                if (new Date(`${String(payload.repeatUntil)}T23:59:59+07:00`).getTime() <
                    Date.parse(String(payload.startsAt)))
                    invalid('Ngày kết thúc lặp phải từ ngày bắt đầu ca trở đi');
            }
            else if (payload.repeatUntil != null && payload.repeatUntil !== '') {
                invalid('Ca không lặp không được có ngày kết thúc lặp');
            }
            if (payload.relatedTaskId != null &&
                (typeof payload.relatedTaskId !== 'number' ||
                    !Number.isInteger(payload.relatedTaskId) ||
                    Number(payload.relatedTaskId) < 1))
                invalid('Công việc liên kết không hợp lệ');
            break;
        }
        case 'training':
            if (typeof payload.expiresOn !== 'string' ||
                !/^\d{4}-\d{2}-\d{2}$/.test(payload.expiresOn) ||
                (() => {
                    const date = new Date(`${payload.expiresOn}T00:00:00Z`);
                    return (Number.isNaN(date.getTime()) ||
                        date.toISOString().slice(0, 10) !== payload.expiresOn);
                })())
                invalid('Ngày hết hạn chứng chỉ/đào tạo không hợp lệ');
            break;
        case 'inspection': {
            const criteria = payload.criteria;
            const criterionCount = Array.isArray(criteria) ? criteria.length : 0;
            if (!Array.isArray(criteria) ||
                criteria.length < 1 ||
                criteria.length > 100 ||
                criteria.some((criterion) => typeof criterion !== 'string' ||
                    criterion.trim().length < 1 ||
                    criterion.trim().length > 500))
                invalid('Đoàn kiểm tra cần từ 1 đến 100 tiêu chí hợp lệ');
            if (payload.results !== undefined &&
                (!Array.isArray(payload.results) ||
                    payload.results.length !== criterionCount ||
                    payload.results.some((result) => !result ||
                        typeof result !== 'object' ||
                        (text(result.score) === '' &&
                            typeof result.score !==
                                'number') ||
                        !Number.isInteger(Number(result.score)) ||
                        Number(result.score) < 0 ||
                        Number(result.score) > 5 ||
                        typeof result.note !== 'string' ||
                        text(result.note).length < 3 ||
                        text(result.note).length > 1000)))
                invalid('Điểm kiểm tra phải từ 0 đến 5 và có ghi chú');
            break;
        }
        case 'okr': {
            if (!/^20\d{2}-Q[1-4]$/.test(text(payload.quarter)))
                invalid('Chu kỳ OKR phải theo định dạng YYYY-Q1 đến YYYY-Q4');
            const results = payload.keyResults;
            if (!Array.isArray(results) ||
                results.length < 1 ||
                results.length > 20 ||
                results.some((result) => !result ||
                    typeof result !== 'object' ||
                    typeof result.title !== 'string' ||
                    !text(result.title) ||
                    !Number.isFinite(Number(result.target))))
                invalid('OKR cần từ 1 đến 20 kết quả then chốt có chỉ tiêu');
            break;
        }
        case 'automation': {
            const condition = payload.condition;
            const action = payload.action;
            if (!condition ||
                condition.type !== 'overdue_task_count' ||
                !Number.isInteger(Number(condition.threshold)) ||
                Number(condition.threshold) < 1 ||
                !action ||
                action.type !== 'notify_manager')
                invalid('Quy tắc hiện chỉ hỗ trợ ngưỡng việc quá hạn và thông báo trưởng khoa');
            break;
        }
        case 'survey': {
            const questions = payload.questions;
            const questionIds = Array.isArray(questions)
                ? questions.map((question) => question && typeof question === 'object'
                    ? question.id
                    : undefined)
                : [];
            if (!Array.isArray(questions) ||
                questions.length < 1 ||
                questions.length > 30 ||
                new Set(questionIds).size !== questionIds.length ||
                questions.some((question) => !question ||
                    typeof question !== 'object' ||
                    typeof question.id !== 'string' ||
                    typeof question.prompt !== 'string' ||
                    !text(question.prompt)))
                invalid('Khảo sát cần từ 1 đến 30 câu hỏi có mã và nội dung');
            break;
        }
    }
    return payload;
}
let AdvancedOperationsService = class AdvancedOperationsService {
    db;
    automationInterval;
    constructor(db) {
        this.db = db;
    }
    onModuleInit() {
        if (this.capabilities().enabled) {
            void this.runScheduledJobs();
            this.automationInterval = setInterval(() => void this.runScheduledJobs(), 15 * 60 * 1000);
            this.automationInterval.unref();
        }
    }
    async runScheduledJobs() {
        try {
            await this.runAutomationRules();
            await this.generateTrainingAlerts();
            if (this.capabilities().shiftTaskGeneration)
                await this.generateShiftTasks();
        }
        catch (error) {
            common_1.Logger.error('Advanced operations scheduled job failed', error, 'AdvancedOperations');
        }
    }
    onModuleDestroy() {
        if (this.automationInterval)
            clearInterval(this.automationInterval);
    }
    async cancelFutureShiftTasks(manager, record, actor) {
        const fingerprint = (0, shift_scheduling_1.shiftScheduleFingerprint)(record.title, record.ownerId, record.payload);
        const result = await manager.query("SELECT o.id occurrenceId,o.taskId,t.title FROM advanced_shift_occurrences o JOIN tasks t ON t.id=o.taskId JOIN task_operations m ON m.taskId=t.id WHERE o.recordId=? AND o.scheduleFingerprint=? AND o.status='active' AND o.startsAt>UTC_TIMESTAMP() AND t.status='todo' AND t.progress=0 AND m.approvalState='draft' AND m.deletedAt IS NULL AND NOT EXISTS(SELECT 1 FROM task_checklist_items i WHERE i.taskId=t.id AND i.completed=true) FOR UPDATE", [record.id, fingerprint]);
        for (const row of databaseRows(result)) {
            if (typeof row.title !== 'string')
                throw new common_1.InternalServerErrorException('Unexpected shift task title in database');
            const taskId = databaseNumber(row.taskId);
            const occurrenceId = databaseNumber(row.occurrenceId);
            await manager.query('UPDATE task_operations SET deletedAt=NOW() WHERE taskId=? AND deletedAt IS NULL', [taskId]);
            await manager.query("UPDATE advanced_shift_occurrences SET status='cancelled' WHERE id=? AND status='active'", [occurrenceId]);
            await manager.query('INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,afterData) VALUES(?,?,?,?,?,?,?,?)', [
                actor.id,
                actor.name ?? `Tài khoản ${actor.id}`,
                record.departmentId,
                'task',
                taskId,
                'shift.task.cancelled',
                row.title.slice(0, 255),
                JSON.stringify({ shiftRecordId: record.id }),
            ]);
        }
    }
    async generateShiftTasks(recordId) {
        if (!this.capabilities().shiftTaskGeneration)
            return 0;
        let createdCount = 0;
        let lastId = 0;
        while (true) {
            const rows = await this.db.query("SELECT id FROM advanced_records WHERE kind='shift' AND status='published'" +
                (recordId ? ' AND id=?' : ' AND id>?') +
                ' ORDER BY id LIMIT 250', recordId ? [recordId] : [lastId]);
            const records = databaseRows(rows);
            if (!records.length)
                break;
            for (const raw of records) {
                const id = databaseNumber(raw.id);
                lastId = id;
                await this.db.transaction(async (manager) => {
                    const [record] = databaseRows(await manager.query("SELECT id,departmentId,ownerId,createdById,title,payload,status FROM advanced_records WHERE id=? AND kind='shift' FOR UPDATE", [id]));
                    if (!record || record.status !== 'published')
                        return;
                    const payload = decode(record.payload);
                    if (!isRecord(payload) ||
                        typeof record.title !== 'string' ||
                        record.ownerId == null) {
                        common_1.Logger.warn(`Skipping invalid published shift record ${id}`, 'AdvancedOperations');
                        return;
                    }
                    const ownerId = databaseNumber(record.ownerId);
                    const departmentId = databaseNumber(record.departmentId);
                    const createdById = databaseNumber(record.createdById);
                    const fingerprint = (0, shift_scheduling_1.shiftScheduleFingerprint)(record.title, ownerId, payload);
                    const occurrences = (0, shift_scheduling_1.upcomingShiftOccurrences)(payload);
                    for (const occurrence of occurrences) {
                        const startsAt = (0, shift_scheduling_1.mysqlDateTime)(occurrence.startsAt);
                        const endsAt = (0, shift_scheduling_1.mysqlDateTime)(occurrence.endsAt);
                        const [active] = databaseRows(await manager.query("SELECT id FROM advanced_shift_occurrences WHERE recordId=? AND startsAt=? AND status='active' FOR UPDATE", [id, startsAt]));
                        if (active)
                            continue;
                        const [existing] = databaseRows(await manager.query('SELECT id,taskId,status FROM advanced_shift_occurrences WHERE recordId=? AND scheduleFingerprint=? AND startsAt=? FOR UPDATE', [id, fingerprint, startsAt]));
                        if (existing) {
                            if (existing.status === 'cancelled') {
                                const restored = await manager.query("UPDATE task_operations m JOIN tasks t ON t.id=m.taskId SET m.deletedAt=NULL WHERE m.taskId=? AND m.deletedAt IS NOT NULL AND m.approvalState='draft' AND t.status='todo' AND t.progress=0 AND NOT EXISTS(SELECT 1 FROM task_checklist_items i WHERE i.taskId=t.id AND i.completed=true)", [databaseNumber(existing.taskId)]);
                                if (databaseAffectedRows(restored) === 1) {
                                    await manager.query("UPDATE advanced_shift_occurrences SET status='active' WHERE id=? AND status='cancelled'", [databaseNumber(existing.id)]);
                                    createdCount += 1;
                                }
                            }
                            continue;
                        }
                        const [owner] = databaseRows(await manager.query('SELECT id,isActive,departmentId FROM users WHERE id=? FOR UPDATE', [ownerId]));
                        if (!owner ||
                            !owner.isActive ||
                            Number(owner.departmentId) !== departmentId) {
                            common_1.Logger.warn(`Skipping shift record ${id}: assigned employee is not active in its department`, 'AdvancedOperations');
                            continue;
                        }
                        const taskTitle = `${record.title} - ${occurrence.dueDate}`.slice(0, 255);
                        const taskResult = await manager.query("INSERT INTO tasks(title,assigneeId,createdById,dueDate,priority,isRecurring,status,progress,createdAt) VALUES(?,?,?,?,?,FALSE,'todo',0,NOW())", [taskTitle, ownerId, createdById, occurrence.dueDate, 'medium']);
                        if (!isRecord(taskResult))
                            throw new common_1.InternalServerErrorException('Shift task insert returned an invalid result');
                        const taskId = Number(taskResult.insertId);
                        if (!Number.isSafeInteger(taskId) || taskId < 1)
                            throw new common_1.InternalServerErrorException('Shift task insert returned an invalid id');
                        await manager.query('INSERT INTO task_operations(taskId) VALUES(?)', [taskId]);
                        await manager.query("INSERT INTO advanced_shift_occurrences(recordId,scheduleFingerprint,startsAt,endsAt,taskId,status) VALUES(?,?,?,?,?,'active')", [id, fingerprint, startsAt, endsAt, taskId]);
                        await manager.query('INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,afterData) VALUES(NULL,?,?,?,?,?,?,?)', [
                            'Hệ thống lịch trực',
                            departmentId,
                            'task',
                            taskId,
                            'shift.task.generated',
                            taskTitle,
                            JSON.stringify({
                                shiftRecordId: id,
                                startsAt,
                                endsAt,
                            }),
                        ]);
                        createdCount += 1;
                    }
                });
            }
            if (recordId || records.length < 250)
                break;
        }
        return createdCount;
    }
    capabilities() {
        const enabled = process.env.ADVANCED_OPERATIONS_ENABLED === 'true' &&
            process.env.ORGANIZATION_ENABLED === 'true' &&
            process.env.WORK_FOUNDATION_ENABLED === 'true';
        return {
            enabled,
            kinds: [...advanced_operations_dto_1.ADVANCED_KINDS],
            integrations: {
                his: false,
                sso: false,
                ldap: false,
                zalo: false,
                telegram: false,
                email: false,
                webhook: false,
                ai: false,
            },
            automationExecution: enabled,
            shiftTaskGeneration: enabled && process.env.ADVANCED_SHIFT_TASKS_ENABLED === 'true',
            surveyResponsesIdentified: true,
        };
    }
    ready() {
        if (!this.capabilities().enabled)
            throw new common_1.ServiceUnavailableException('Nghiệp vụ nâng cao đang tắt; cần migration và bật cờ sau phê duyệt');
    }
    ensureDepartment(actor, departmentId) {
        if (!Number.isInteger(departmentId) || departmentId < 1)
            throw new common_1.BadRequestException('Khoa/phòng không hợp lệ');
        if (!['admin', 'viewer'].includes(actor.role) &&
            Number(actor.departmentId) !== departmentId)
            throw new common_1.ForbiddenException('Chỉ được thao tác trong khoa/phòng của mình');
    }
    async record(id, actor, db = this.db) {
        this.ensureDepartment(actor, Number(actor.departmentId ?? 1));
        const rows = await db.query('SELECT * FROM advanced_records WHERE id=?' +
            (['admin', 'viewer'].includes(actor.role) ? '' : ' AND departmentId=?'), ['admin', 'viewer'].includes(actor.role)
            ? [id]
            : [id, actor.departmentId]);
        if (!rows.length)
            throw new common_1.NotFoundException('Không tìm thấy hồ sơ');
        return {
            ...rows[0],
            payload: decode(rows[0].payload),
        };
    }
    async audit(db, actor, record, action, afterData) {
        await db.query('INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,afterData) VALUES(?,?,?,?,?,?,?,?)', [
            actor.id,
            actor.name ?? `Tài khoản ${actor.id}`,
            record.departmentId,
            'advanced_' + record.kind,
            record.id,
            action,
            record.title.slice(0, 255),
            afterData == null ? null : JSON.stringify(afterData),
        ]);
    }
    async list(actor, kind) {
        this.ready();
        if (kind && !advanced_operations_dto_1.ADVANCED_KINDS.includes(kind))
            throw new common_1.BadRequestException('Loại hồ sơ không hợp lệ');
        let where = '1=1';
        const values = [];
        if (!['admin', 'viewer'].includes(actor.role)) {
            if (!actor.departmentId)
                throw new common_1.ForbiddenException('Tài khoản chưa được gán khoa/phòng');
            where += ' AND departmentId=?';
            values.push(actor.departmentId);
        }
        if (kind) {
            where += ' AND kind=?';
            values.push(kind);
        }
        if (['staff', 'leader'].includes(actor.role)) {
            where +=
                " AND ((kind IN ('sop','okr','survey') AND status IN ('published','completed','closed')) OR ownerId=?)";
            values.push(actor.id);
        }
        if (actor.role === 'viewer') {
            where += " AND status IN ('published','completed','closed')";
        }
        const rows = await this.db.query('SELECT r.*,u.name ownerName,c.name creatorName,a.version acknowledgedVersion,s.id submittedResponseId FROM advanced_records r LEFT JOIN users u ON u.id=r.ownerId LEFT JOIN users c ON c.id=r.createdById LEFT JOIN advanced_acknowledgements a ON a.recordId=r.id AND a.version=r.version AND a.userId=? LEFT JOIN advanced_survey_responses s ON s.recordId=r.id AND s.userId=? WHERE ' +
            where.replace(/\b(departmentId|kind|ownerId|status)\b/g, 'r.$1') +
            ' ORDER BY r.updatedAt DESC,r.id DESC LIMIT 500', [actor.id, actor.id, ...values]);
        return rows.map((row) => ({
            ...row,
            payload: decode(row.payload),
        }));
    }
    async save(id, actor, dto) {
        this.ready();
        this.ensureDepartment(actor, Number(dto.departmentId));
        const title = text(dto.title);
        const titleEn = text(dto.titleEn);
        const description = text(dto.description);
        const descriptionEn = text(dto.descriptionEn);
        if (!title ||
            title.length > 200 ||
            titleEn.length > 200 ||
            description.length > 4000 ||
            descriptionEn.length > 4000)
            throw new common_1.BadRequestException('Tiêu đề hoặc mô tả không hợp lệ');
        (0, patient_data_policy_1.assertOperationalText)(title, titleEn, description, descriptionEn);
        const payload = validateAdvancedPayload(dto.kind, dto.payload);
        assertTextValues(payload);
        const hasEnglishContent = !!titleEn ||
            !!descriptionEn ||
            (typeof payload.contentEn === 'string' && !!text(payload.contentEn));
        const hasBilingualFields = Object.prototype.hasOwnProperty.call(dto, 'titleEn') ||
            Object.prototype.hasOwnProperty.call(dto, 'descriptionEn') ||
            Object.prototype.hasOwnProperty.call(payload, 'contentEn');
        if (hasEnglishContent &&
            process.env.BILINGUAL_CONTENT_ENABLED !== 'true')
            throw new common_1.ServiceUnavailableException('Trường tiếng Anh chưa được bật trên máy chủ');
        if (['shift', 'training'].includes(dto.kind) && dto.ownerId == null)
            throw new common_1.BadRequestException('Cần chọn nhân viên phụ trách');
        const requestedStatus = dto.kind === 'automation' ? 'paused' : dto.status;
        if (dto.kind === 'automation' && dto.status === 'published')
            throw new common_1.BadRequestException('Tự động hóa chưa có bộ thực thi; quy tắc được lưu ở trạng thái tạm dừng');
        const ownerId = dto.ownerId ?? null;
        const saved = await this.db.transaction(async (manager) => {
            if (ownerId != null) {
                const [owner] = await manager.query('SELECT id,departmentId,isActive FROM users WHERE id=? FOR UPDATE', [ownerId]);
                if (!owner ||
                    !owner.isActive ||
                    Number(owner.departmentId) !== Number(dto.departmentId))
                    throw new common_1.BadRequestException('Người phụ trách phải đang hoạt động và thuộc khoa/phòng');
            }
            if (dto.kind === 'shift' && payload.relatedTaskId != null) {
                const [task] = await manager.query('SELECT t.id FROM tasks t JOIN users u ON u.id=t.assigneeId LEFT JOIN task_operations m ON m.taskId=t.id WHERE t.id=? AND u.departmentId=? AND m.deletedAt IS NULL', [payload.relatedTaskId, dto.departmentId]);
                if (!task)
                    throw new common_1.BadRequestException('Công việc liên kết phải còn hoạt động và thuộc cùng khoa/phòng');
            }
            let record;
            if (id) {
                await manager.query('SELECT id FROM advanced_records WHERE id=? FOR UPDATE', [id]);
                record = await this.record(id, actor, manager);
                if (actor.role !== 'admin' && record.createdById !== actor.id)
                    throw new common_1.ForbiddenException('Chỉ người tạo hoặc admin được sửa hồ sơ');
                if (record.kind !== dto.kind)
                    throw new common_1.BadRequestException('Không được đổi loại hồ sơ');
                const nextVersion = Number(record.version) + 1;
                const status = requestedStatus ?? record.status;
                if (this.capabilities().shiftTaskGeneration &&
                    record.kind === 'shift' &&
                    record.status === 'published' &&
                    (status !== 'published' ||
                        (0, shift_scheduling_1.shiftScheduleFingerprint)(record.title, record.ownerId, record.payload) !== (0, shift_scheduling_1.shiftScheduleFingerprint)(title, ownerId, payload)))
                    await this.cancelFutureShiftTasks(manager, record, actor);
                const next = {
                    ...record,
                    departmentId: Number(dto.departmentId),
                    ownerId,
                    title,
                    titleEn: titleEn || null,
                    description: description || null,
                    descriptionEn: descriptionEn || null,
                    status,
                    version: nextVersion,
                    payload,
                };
                if (hasBilingualFields &&
                    process.env.BILINGUAL_CONTENT_ENABLED === 'true') {
                    await manager.query('UPDATE advanced_records SET ownerId=?,title=?,titleEn=?,description=?,descriptionEn=?,status=?,version=?,payload=? WHERE id=?', [
                        ownerId,
                        title,
                        titleEn || null,
                        description || null,
                        descriptionEn || null,
                        status,
                        nextVersion,
                        JSON.stringify(payload),
                        id,
                    ]);
                }
                else {
                    await manager.query('UPDATE advanced_records SET ownerId=?,title=?,description=?,status=?,version=?,payload=? WHERE id=?', [
                        ownerId,
                        title,
                        description || null,
                        status,
                        nextVersion,
                        JSON.stringify(payload),
                        id,
                    ]);
                }
                record = next;
            }
            else {
                const status = requestedStatus ?? 'draft';
                const result = hasEnglishContent
                    ? await manager.query('INSERT INTO advanced_records(kind,departmentId,ownerId,createdById,title,titleEn,description,descriptionEn,status,payload) VALUES(?,?,?,?,?,?,?,?,?,?)', [
                        dto.kind,
                        dto.departmentId,
                        ownerId,
                        actor.id,
                        title,
                        titleEn || null,
                        description || null,
                        descriptionEn || null,
                        status,
                        JSON.stringify(payload),
                    ])
                    : await manager.query('INSERT INTO advanced_records(kind,departmentId,ownerId,createdById,title,description,status,payload) VALUES(?,?,?,?,?,?,?,?)', [
                        dto.kind,
                        dto.departmentId,
                        ownerId,
                        actor.id,
                        title,
                        description || null,
                        status,
                        JSON.stringify(payload),
                    ]);
                record = {
                    id: Number(result.insertId),
                    kind: dto.kind,
                    departmentId: dto.departmentId,
                    ownerId,
                    createdById: actor.id,
                    title,
                    titleEn: titleEn || null,
                    description: description || null,
                    descriptionEn: descriptionEn || null,
                    status,
                    version: 1,
                    payload,
                };
            }
            await manager.query('INSERT INTO advanced_record_versions(recordId,version,snapshot,actorId) VALUES(?,?,?,?)', [record.id, record.version, JSON.stringify(record), actor.id]);
            await this.audit(manager, actor, record, id ? 'advanced.update' : 'advanced.create', record);
            return record;
        });
        const generatedTasks = saved.kind === 'shift' && saved.status === 'published'
            ? await this.generateShiftTasks(saved.id)
            : 0;
        return { ...saved, ...(saved.kind === 'shift' ? { generatedTasks } : {}) };
    }
    async updateStatus(id, actor, status) {
        this.ready();
        const record = await this.record(id, actor);
        if (actor.role !== 'admin' && record.createdById !== actor.id)
            throw new common_1.ForbiddenException('Chỉ người tạo hoặc admin được đổi trạng thái');
        const allowed = {
            sop: ['draft', 'published', 'paused'],
            shift: ['draft', 'published', 'completed', 'paused'],
            training: ['draft', 'published', 'completed', 'paused'],
            inspection: ['draft', 'published', 'completed', 'paused'],
            okr: ['draft', 'published', 'completed', 'paused'],
            automation: ['paused', 'published'],
            survey: ['draft', 'published', 'closed'],
        };
        if (!allowed[record.kind]?.includes(status))
            throw new common_1.BadRequestException('Trạng thái không hợp lệ cho hồ sơ này');
        await this.db.transaction(async (manager) => {
            await manager.query('SELECT id FROM advanced_records WHERE id=? FOR UPDATE', [id]);
            const current = await this.record(id, actor, manager);
            if (current.kind === 'shift' &&
                status !== 'published' &&
                this.capabilities().shiftTaskGeneration)
                await this.cancelFutureShiftTasks(manager, current, actor);
            await manager.query('UPDATE advanced_records SET status=? WHERE id=?', [
                status,
                id,
            ]);
            await this.audit(manager, actor, current, 'advanced.status.' + status);
        });
        const generatedTasks = record.kind === 'shift' && status === 'published'
            ? await this.generateShiftTasks(id)
            : 0;
        return { id, status, generatedTasks };
    }
    async versions(id, actor) {
        this.ready();
        const record = await this.record(id, actor);
        if (actor.role !== 'admin' && record.createdById !== actor.id)
            throw new common_1.ForbiddenException('Chỉ người tạo hoặc admin được xem lịch sử');
        const rows = await this.db.query('SELECT version,snapshot,actorId,createdAt FROM advanced_record_versions WHERE recordId=? ORDER BY version DESC LIMIT 50', [id]);
        return rows.map((row) => ({
            ...row,
            snapshot: decode(row.snapshot),
        }));
    }
    async shiftTasks(id, actor) {
        this.ready();
        if (!this.capabilities().shiftTaskGeneration)
            throw new common_1.ServiceUnavailableException('Tự sinh công việc theo ca chưa được bật');
        const record = await this.record(id, actor);
        if (record.kind !== 'shift')
            throw new common_1.BadRequestException('Hồ sơ không phải lịch trực');
        const rows = await this.db.query('SELECT o.startsAt,o.endsAt,o.taskId,o.status,t.title,t.dueDate,t.status taskStatus FROM advanced_shift_occurrences o JOIN tasks t ON t.id=o.taskId WHERE o.recordId=? ORDER BY o.startsAt DESC LIMIT 100', [id]);
        return databaseRows(rows).map((row) => {
            if ((row.status !== 'active' && row.status !== 'cancelled') ||
                typeof row.title !== 'string' ||
                typeof row.taskStatus !== 'string')
                throw new common_1.InternalServerErrorException('Unexpected shift task database row');
            const dueDate = row.dueDate instanceof Date
                ? row.dueDate.toISOString().slice(0, 10)
                : row.dueDate;
            if (typeof dueDate !== 'string')
                throw new common_1.InternalServerErrorException('Unexpected shift task due date');
            return {
                startsAt: databaseDate(row.startsAt),
                endsAt: databaseDate(row.endsAt),
                taskId: databaseNumber(row.taskId),
                status: row.status,
                taskTitle: row.title,
                dueDate,
                taskStatus: row.taskStatus,
            };
        });
    }
    async acknowledgements(id, actor) {
        this.ready();
        const record = await this.record(id, actor);
        if (record.kind !== 'sop' ||
            (actor.role !== 'admin' && record.createdById !== actor.id))
            throw new common_1.ForbiddenException('Chỉ admin hoặc người tạo SOP được xem trạng thái xác nhận');
        if (record.status !== 'published')
            throw new common_1.BadRequestException('Chỉ SOP đang áp dụng mới có trạng thái xác nhận');
        const result = await this.db.query('SELECT u.id userId,u.name,u.role,a.acknowledgedAt FROM users u LEFT JOIN advanced_acknowledgements a ON a.recordId=? AND a.version=? AND a.userId=u.id WHERE u.departmentId=? AND u.isActive=true AND u.role<>? ORDER BY u.name,u.id', [id, record.version, record.departmentId, 'viewer']);
        return {
            recordId: id,
            version: record.version,
            users: databaseRows(result).map((row) => {
                if (typeof row.name !== 'string' || typeof row.role !== 'string')
                    throw new common_1.InternalServerErrorException('Unexpected acknowledgement database row');
                return {
                    userId: databaseNumber(row.userId),
                    name: row.name,
                    role: row.role,
                    acknowledgedAt: row.acknowledgedAt == null
                        ? null
                        : databaseDate(row.acknowledgedAt),
                };
            }),
        };
    }
    async automationRuns(id, actor) {
        this.ready();
        const record = await this.record(id, actor);
        if (record.kind !== 'automation' ||
            (actor.role !== 'admin' && record.createdById !== actor.id))
            throw new common_1.ForbiddenException('Chỉ admin hoặc người tạo quy tắc được xem lịch sử chạy');
        const result = await this.db.query('SELECT id,ruleId,status,evaluatedTaskCount,notificationsCreated,errorCode,startedAt,completedAt,durationMs FROM advanced_automation_runs WHERE ruleId=? ORDER BY startedAt DESC,id DESC LIMIT 100', [id]);
        return databaseRows(result).map((row) => {
            if (row.status !== 'success' && row.status !== 'failed')
                throw new common_1.InternalServerErrorException('Unexpected automation history status');
            if (row.errorCode != null && typeof row.errorCode !== 'string')
                throw new common_1.InternalServerErrorException('Unexpected automation history error code');
            return {
                id: databaseNumber(row.id),
                ruleId: databaseNumber(row.ruleId),
                status: row.status,
                evaluatedTaskCount: databaseNumber(row.evaluatedTaskCount),
                notificationsCreated: databaseNumber(row.notificationsCreated),
                errorCode: row.errorCode ?? null,
                startedAt: databaseDate(row.startedAt),
                completedAt: databaseDate(row.completedAt),
                durationMs: databaseNumber(row.durationMs),
            };
        });
    }
    async runAutomationRules() {
        if (!this.capabilities().enabled)
            return { evaluated: 0, notified: 0 };
        const rules = await this.db.query("SELECT id,departmentId,title,payload FROM advanced_records WHERE kind='automation' AND status='published'");
        let notified = 0;
        const today = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(new Date());
        for (const rule of rules) {
            const payload = decode(rule.payload);
            const condition = payload.condition;
            const threshold = Number(condition?.threshold);
            if (!Number.isInteger(threshold) || threshold < 1)
                continue;
            const startedAt = new Date();
            let evaluatedTaskCount = 0;
            let ruleNotified = 0;
            try {
                const overdue = await this.db.query("SELECT t.id,t.title FROM tasks t JOIN users u ON u.id=t.assigneeId LEFT JOIN task_operations m ON m.taskId=t.id WHERE u.departmentId=? AND t.status<>'done' AND t.dueDate<? AND m.deletedAt IS NULL ORDER BY t.dueDate,t.id", [rule.departmentId, today]);
                evaluatedTaskCount = overdue.length;
                if (overdue.length >= threshold) {
                    const managers = await this.db.query("SELECT id FROM users WHERE departmentId=? AND role='manager' AND isActive=true", [rule.departmentId]);
                    for (const manager of managers) {
                        for (const task of overdue) {
                            const result = await this.db.query("INSERT IGNORE INTO notifications(taskId,userId,title,message,type,notificationDate) VALUES(?,?,?,?,'overdue',?)", [
                                task.id,
                                manager.id,
                                `Quy tắc quá hạn: ${rule.title}`.slice(0, 255),
                                `Khoa/phòng có ${overdue.length} công việc quá hạn; cần kiểm tra "${String(task.title).slice(0, 200)}".`,
                                today,
                            ]);
                            ruleNotified += Number(result.affectedRows ?? 0);
                        }
                    }
                }
            }
            catch (error) {
                const errorCode = typeof error === 'object' &&
                    error !== null &&
                    'code' in error &&
                    typeof error.code === 'string'
                    ? error.code.slice(0, 80)
                    : 'AUTOMATION_RUN_FAILED';
                const completedAt = new Date();
                await this.db.query('INSERT INTO advanced_automation_runs(ruleId,departmentId,status,evaluatedTaskCount,notificationsCreated,errorCode,startedAt,completedAt,durationMs) VALUES(?,?,?,?,?,?,?,?,?)', [
                    rule.id,
                    rule.departmentId,
                    'failed',
                    evaluatedTaskCount,
                    ruleNotified,
                    errorCode,
                    startedAt,
                    completedAt,
                    Math.max(0, completedAt.getTime() - startedAt.getTime()),
                ]);
                throw error;
            }
            const completedAt = new Date();
            await this.db.query('INSERT INTO advanced_automation_runs(ruleId,departmentId,status,evaluatedTaskCount,notificationsCreated,errorCode,startedAt,completedAt,durationMs) VALUES(?,?,?,?,?,?,?,?,?)', [
                rule.id,
                rule.departmentId,
                'success',
                evaluatedTaskCount,
                ruleNotified,
                null,
                startedAt,
                completedAt,
                Math.max(0, completedAt.getTime() - startedAt.getTime()),
            ]);
            notified += ruleNotified;
        }
        return { evaluated: rules.length, notified };
    }
    async generateTrainingAlerts() {
        if (!this.capabilities().enabled)
            return { alerted: 0 };
        const records = await this.db.query("SELECT id,ownerId,title,payload,version FROM advanced_records WHERE kind='training' AND status='published' AND ownerId IS NOT NULL");
        const today = new Date(new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(new Date()) + 'T00:00:00Z');
        const limit = new Date(today);
        limit.setUTCDate(limit.getUTCDate() + 30);
        let alerted = 0;
        for (const record of records) {
            const payload = decode(record.payload);
            if (typeof payload.expiresOn !== 'string')
                continue;
            const expiry = new Date(`${payload.expiresOn}T00:00:00Z`);
            if (Number.isNaN(expiry.getTime()) ||
                expiry.toISOString().slice(0, 10) !== payload.expiresOn ||
                expiry > limit)
                continue;
            const recipients = await this.db.query("SELECT id FROM users WHERE isActive=true AND (id=? OR (role='manager' AND departmentId=(SELECT departmentId FROM advanced_records WHERE id=?)))", [record.ownerId, record.id]);
            for (const recipient of recipients) {
                const result = await this.db.query('INSERT IGNORE INTO advanced_alerts(recordId,userId,alertType,message) VALUES(?,?,?,?)', [
                    record.id,
                    recipient.id,
                    `training_expiry_v${record.version}`,
                    `Đào tạo/chứng chỉ "${String(record.title).slice(0, 200)}" hết hạn ngày ${payload.expiresOn}.`,
                ]);
                alerted += Number(result.affectedRows ?? 0);
            }
        }
        return { alerted };
    }
    async alerts(actor) {
        this.ready();
        return this.db.query('SELECT id,recordId,alertType,message,readAt,createdAt FROM advanced_alerts WHERE userId=? ORDER BY readAt IS NULL DESC,createdAt DESC LIMIT 100', [actor.id]);
    }
    async markAlertAsRead(id, actor) {
        this.ready();
        const result = await this.db.query('UPDATE advanced_alerts SET readAt=COALESCE(readAt,NOW()) WHERE id=? AND userId=?', [id, actor.id]);
        if (!result.affectedRows)
            throw new common_1.NotFoundException('Không tìm thấy nhắc việc');
        return { id, read: true };
    }
    async acknowledge(id, actor) {
        this.ready();
        if (actor.role === 'viewer')
            throw new common_1.ForbiddenException('Tài khoản chỉ xem không thể xác nhận SOP');
        const record = await this.record(id, actor);
        if (record.kind !== 'sop' || record.status !== 'published')
            throw new common_1.BadRequestException('Chỉ xác nhận SOP đang được áp dụng');
        await this.db.query('INSERT IGNORE INTO advanced_acknowledgements(recordId,version,userId) VALUES(?,?,?)', [id, record.version, actor.id]);
        const [ack] = await this.db.query('SELECT acknowledgedAt FROM advanced_acknowledgements WHERE recordId=? AND version=? AND userId=?', [id, record.version, actor.id]);
        return {
            recordId: id,
            version: record.version,
            acknowledgedAt: ack.acknowledgedAt,
        };
    }
    async submitSurveyResponse(id, actor, answers) {
        this.ready();
        if (actor.role === 'viewer')
            throw new common_1.ForbiddenException('Tài khoản chỉ xem không thể trả lời khảo sát');
        const record = await this.record(id, actor);
        if (record.kind !== 'survey' || record.status !== 'published')
            throw new common_1.BadRequestException('Khảo sát chưa mở');
        const questions = record.payload.questions;
        const questionIds = new Set(questions.map((question) => question.id));
        const answerIds = Object.keys(answers);
        if (answerIds.length !== questionIds.size ||
            answerIds.some((key) => !questionIds.has(key)))
            throw new common_1.BadRequestException('Câu trả lời không khớp bộ câu hỏi');
        for (const answer of Object.values(answers)) {
            if (typeof answer !== 'string' &&
                typeof answer !== 'number' &&
                !Array.isArray(answer))
                throw new common_1.BadRequestException('Định dạng câu trả lời không hợp lệ');
            const answerText = Array.isArray(answer)
                ? answer.join(' ')
                : String(answer);
            if (answerText.length > 2000)
                throw new common_1.BadRequestException('Câu trả lời vượt quá 2000 ký tự');
            (0, patient_data_policy_1.assertOperationalText)(answerText);
        }
        try {
            await this.db.query('INSERT INTO advanced_survey_responses(recordId,userId,answers) VALUES(?,?,?)', [id, actor.id, JSON.stringify(answers)]);
        }
        catch (error) {
            if (error.code === 'ER_DUP_ENTRY')
                throw new common_1.ConflictException('Bạn đã gửi câu trả lời khảo sát này');
            throw error;
        }
        return { submitted: true };
    }
    async surveyResponses(id, actor) {
        this.ready();
        const record = await this.record(id, actor);
        if (record.kind !== 'survey' ||
            (actor.role !== 'admin' && record.createdById !== actor.id))
            throw new common_1.ForbiddenException('Chỉ admin hoặc người tạo khảo sát được xem danh tính người trả lời');
        const rows = await this.db.query('SELECT r.id,r.userId,u.name,u.employeeCode,r.answers,r.submittedAt FROM advanced_survey_responses r JOIN users u ON u.id=r.userId WHERE r.recordId=? ORDER BY r.submittedAt', [id]);
        return rows.map((row) => ({
            ...row,
            answers: decode(row.answers),
        }));
    }
};
exports.AdvancedOperationsService = AdvancedOperationsService;
exports.AdvancedOperationsService = AdvancedOperationsService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeorm_1.DataSource])
], AdvancedOperationsService);
//# sourceMappingURL=advanced-operations.service.js.map