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
exports.TaskEvidenceService = void 0;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const node_fs_1 = require("node:fs");
const promises_1 = require("node:fs/promises");
const node_path_1 = require("node:path");
const typeorm_1 = require("typeorm");
const work_service_1 = require("../work/work.service");
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const allowedTypes = new Map([
    ['image/jpeg', { extension: 'jpg', mimeType: 'image/jpeg' }],
    ['image/png', { extension: 'png', mimeType: 'image/png' }],
    ['application/pdf', { extension: 'pdf', mimeType: 'application/pdf' }],
]);
let TaskEvidenceService = class TaskEvidenceService {
    db;
    work;
    constructor(db, work) {
        this.db = db;
        this.work = work;
    }
    enabled() {
        const storage = process.env.TASK_EVIDENCE_STORAGE_DIR ?? '';
        return (process.env.TASK_EVIDENCE_ENABLED === 'true' &&
            process.env.WORK_FOUNDATION_ENABLED === 'true' &&
            (0, node_path_1.isAbsolute)(storage));
    }
    capabilities() {
        return { enabled: this.enabled(), maxFileBytes: MAX_FILE_BYTES };
    }
    async list(taskId, actor) {
        this.requireEnabled();
        const task = await this.work.findOne(taskId, actor);
        const rows = await this.db.query('SELECT id,taskId,uploaderId,originalName,mimeType,byteSize,createdAt FROM task_evidence WHERE taskId=? ORDER BY id DESC', [taskId]);
        return rows.map((row) => ({
            ...row,
            canDelete: actor.role === 'admin' ||
                actor.id === row.uploaderId ||
                actor.id === task.createdById,
        }));
    }
    async add(taskId, file, actor) {
        this.requireEnabled();
        if (!file?.buffer?.length)
            throw new common_1.BadRequestException('Thiếu file minh chứng');
        if (file.buffer.length > MAX_FILE_BYTES)
            throw new common_1.BadRequestException('File tối đa 5 MB');
        const task = await this.work.findOne(taskId, actor);
        if (task.locked)
            throw new common_1.ForbiddenException('Không thể thêm minh chứng khi công việc đã khóa');
        const type = this.detectType(file.buffer);
        const extension = type.extension;
        const storageKey = `${(0, node_crypto_1.randomUUID)()}.${extension}`;
        const root = (0, node_path_1.resolve)(process.env.TASK_EVIDENCE_STORAGE_DIR);
        const target = (0, node_path_1.join)(root, storageKey);
        await (0, promises_1.mkdir)(root, { recursive: true, mode: 0o700 });
        await (0, promises_1.writeFile)(target, file.buffer, { flag: 'wx', mode: 0o600 });
        try {
            const saved = await this.db.transaction(async (manager) => {
                const result = await manager.query('INSERT INTO task_evidence(taskId,uploaderId,originalName,mimeType,byteSize,storageKey) VALUES(?,?,?,?,?,?)', [
                    taskId,
                    actor.id,
                    this.safeName(file.originalname),
                    type.mimeType,
                    file.buffer.length,
                    storageKey,
                ]);
                await manager.query("INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,afterData) SELECT ?,?,u.departmentId,'task',?,'evidence.add','Minh chứng công việc',JSON_OBJECT('evidenceId',?) FROM tasks t LEFT JOIN users u ON u.id=t.assigneeId WHERE t.id=?", [
                    actor.id,
                    actor.name ?? `Tài khoản ${actor.id}`,
                    taskId,
                    Number(result.insertId),
                    taskId,
                ]);
                return Number(result.insertId);
            });
            return {
                id: saved,
                taskId,
                uploaderId: actor.id,
                originalName: this.safeName(file.originalname),
                mimeType: type.mimeType,
                byteSize: file.buffer.length,
            };
        }
        catch (error) {
            await (0, promises_1.unlink)(target);
            throw error;
        }
    }
    async download(taskId, evidenceId, actor) {
        this.requireEnabled();
        await this.work.findOne(taskId, actor);
        const rows = await this.db.query('SELECT * FROM task_evidence WHERE id=? AND taskId=?', [evidenceId, taskId]);
        const row = rows[0];
        if (!row)
            throw new common_1.NotFoundException('Không tìm thấy file minh chứng');
        const root = (0, node_path_1.resolve)(process.env.TASK_EVIDENCE_STORAGE_DIR);
        const target = (0, node_path_1.resolve)(root, row.storageKey);
        if (!target.startsWith(`${root}\\`) && !target.startsWith(`${root}/`))
            throw new common_1.NotFoundException('Không tìm thấy file minh chứng');
        return {
            stream: (0, node_fs_1.createReadStream)(target),
            filename: row.originalName,
            mimeType: row.mimeType,
        };
    }
    async remove(taskId, evidenceId, actor) {
        this.requireEnabled();
        const task = await this.work.findOne(taskId, actor);
        const rows = await this.db.query('SELECT * FROM task_evidence WHERE id=? AND taskId=?', [evidenceId, taskId]);
        const row = rows[0];
        if (!row)
            throw new common_1.NotFoundException('Không tìm thấy file minh chứng');
        if (actor.role !== 'admin' &&
            actor.id !== row.uploaderId &&
            actor.id !== task.createdById)
            throw new common_1.ForbiddenException('Không được xóa minh chứng này');
        if (task.locked)
            throw new common_1.ForbiddenException('Không thể xóa minh chứng khi công việc đã khóa');
        const root = (0, node_path_1.resolve)(process.env.TASK_EVIDENCE_STORAGE_DIR);
        const target = (0, node_path_1.resolve)(root, row.storageKey);
        if (!target.startsWith(`${root}\\`) && !target.startsWith(`${root}/`))
            throw new common_1.NotFoundException('Không tìm thấy file minh chứng');
        const contents = await (0, promises_1.readFile)(target);
        await (0, promises_1.unlink)(target);
        try {
            await this.db.transaction(async (manager) => {
                await manager.query('DELETE FROM task_evidence WHERE id=?', [
                    evidenceId,
                ]);
                await manager.query("INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,afterData) SELECT ?,?,u.departmentId,'task',?,'evidence.delete','Minh chứng công việc',JSON_OBJECT('evidenceId',?) FROM tasks t LEFT JOIN users u ON u.id=t.assigneeId WHERE t.id=?", [
                    actor.id,
                    actor.name ?? `Tài khoản ${actor.id}`,
                    taskId,
                    evidenceId,
                    taskId,
                ]);
            });
        }
        catch (error) {
            try {
                await (0, promises_1.writeFile)(target, contents, { flag: 'wx', mode: 0o600 });
            }
            catch (restoreError) {
                throw new AggregateError([error, restoreError], 'Database rollback succeeded but the evidence file could not be restored');
            }
            throw error;
        }
        return { deleted: true };
    }
    requireEnabled() {
        if (!this.enabled())
            throw new common_1.ServiceUnavailableException('Minh chứng chưa được bật hoặc chưa cấu hình vùng lưu trữ riêng');
    }
    detectType(buffer) {
        const type = buffer.length >= 8 &&
            buffer
                .subarray(0, 8)
                .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
            ? 'image/png'
            : buffer.length >= 3 &&
                buffer[0] === 0xff &&
                buffer[1] === 0xd8 &&
                buffer[2] === 0xff
                ? 'image/jpeg'
                : buffer.subarray(0, 5).toString('ascii') === '%PDF-'
                    ? 'application/pdf'
                    : '';
        const detected = allowedTypes.get(type);
        if (!detected)
            throw new common_1.BadRequestException('Chỉ nhận ảnh JPEG/PNG hoặc PDF');
        return detected;
    }
    safeName(value) {
        const name = value
            .replace(/[\\/\u0000-\u001f\u007f]/g, '_')
            .trim()
            .slice(0, 180);
        return name || 'evidence';
    }
};
exports.TaskEvidenceService = TaskEvidenceService;
exports.TaskEvidenceService = TaskEvidenceService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeorm_1.DataSource,
        work_service_1.WorkService])
], TaskEvidenceService);
//# sourceMappingURL=task-evidence.service.js.map