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
exports.BackupController = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const node_crypto_1 = require("node:crypto");
const class_validator_1 = require("class-validator");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../common/guards/roles.guard");
const roles_decorator_1 = require("../common/decorators/roles.decorator");
const enabled = () => process.env.BACKUP_MANAGEMENT_ENABLED === 'true';
class PolicyDto {
    enabled;
    hourVN;
    retentionDays;
}
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], PolicyDto.prototype, "enabled", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(23),
    __metadata("design:type", Number)
], PolicyDto.prototype, "hourVN", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(7),
    (0, class_validator_1.Max)(365),
    __metadata("design:type", Number)
], PolicyDto.prototype, "retentionDays", void 0);
let BackupController = class BackupController {
    db;
    constructor(db) {
        this.db = db;
    }
    ready() {
        if (!enabled())
            throw new common_1.ServiceUnavailableException('Quản lý sao lưu chưa được bật');
    }
    capabilities() {
        return {
            enabled: enabled(),
            workerConfigured: process.env.BACKUP_AUTOMATION_ENABLED === 'true' &&
                !!process.env.CAREOPS_BACKUP_DIR &&
                !!process.env.CAREOPS_BACKUP_KEY_FILE,
        };
    }
    async list() {
        this.ready();
        const [policies, jobs] = await Promise.all([
            this.db.query("SELECT enabled,hourVN,retentionDays,DATE_FORMAT(nextRun,'%Y-%m-%dT%H:%i:%sZ') nextRun FROM backup_policy WHERE id=1"),
            this.db.query('SELECT id,kind,parentId,state,summary,errorCode,createdAt,finishedAt FROM backup_jobs ORDER BY createdAt DESC,id DESC LIMIT 100'),
        ]);
        return {
            policy: policies[0],
            jobs: jobs.map((job) => ({
                ...job,
                summary: typeof job.summary === 'string'
                    ? JSON.parse(job.summary)
                    : job.summary,
            })),
        };
    }
    async policy(dto, req) {
        this.ready();
        if (dto.enabled && process.env.BACKUP_AUTOMATION_ENABLED !== 'true')
            throw new common_1.BadRequestException('Cần cấu hình và chạy worker sao lưu trước');
        const day = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Ho_Chi_Minh',
        }).format(new Date());
        const next = new Date(day + 'T' + String(dto.hourVN).padStart(2, '0') + ':00:00+07:00');
        if (next.getTime() <= Date.now())
            next.setTime(next.getTime() + 86400000);
        return this.db.transaction(async (db) => {
            await db.query('UPDATE backup_policy SET enabled=?,hourVN=?,retentionDays=?,nextRun=?,updatedBy=? WHERE id=1', [
                dto.enabled,
                dto.hourVN,
                dto.retentionDays,
                next.toISOString().slice(0, 19).replace('T', ' '),
                req.user.id,
            ]);
            await db.query("INSERT INTO audit_events(actorId,actorName,entityType,entityId,action,summary) VALUES(?,?,'backup_policy',1,'backup.policy.save','Cập nhật lịch sao lưu mã hóa')", [req.user.id, req.user.name]);
            return { saved: true };
        });
    }
    async enqueue(kind, parentId, actor) {
        this.ready();
        if (process.env.BACKUP_AUTOMATION_ENABLED !== 'true')
            throw new common_1.ServiceUnavailableException('Worker sao lưu chưa được cấu hình');
        if (parentId &&
            !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(parentId))
            throw new common_1.BadRequestException('Mã sao lưu không hợp lệ');
        return this.db.transaction(async (db) => {
            await db.query('SELECT id FROM backup_policy WHERE id=1 FOR UPDATE');
            const [waiting] = await db.query("SELECT id FROM backup_jobs WHERE state IN ('queued','running') LIMIT 1");
            if (waiting)
                throw new common_1.BadRequestException('Đang có yêu cầu sao lưu hoặc kiểm tra; hãy chờ hoàn tất');
            if (parentId) {
                const [backup] = await db.query("SELECT id FROM backup_jobs WHERE id=? AND kind='backup' AND state IN ('completed','failed')", [parentId]);
                if (!backup)
                    throw new common_1.BadRequestException('Bản sao lưu không còn khả dụng');
            }
            const id = (0, node_crypto_1.randomUUID)();
            await db.query('INSERT INTO backup_jobs(id,kind,parentId,actorId) VALUES(?,?,?,?)', [id, kind, parentId, actor.id]);
            await db.query("INSERT INTO audit_events(actorId,actorName,entityType,entityId,action,summary,afterData) VALUES(?,?,'backup_job',0,?,'Yêu cầu vận hành sao lưu',JSON_OBJECT('jobId',?))", [actor.id, actor.name, 'backup.' + kind, id]);
            return { id, state: 'queued' };
        });
    }
    create(req) {
        return this.enqueue('backup', null, req.user);
    }
    verify(id, req) {
        return this.enqueue('verify', id, req.user);
    }
};
exports.BackupController = BackupController;
__decorate([
    (0, common_1.Get)('capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], BackupController.prototype, "capabilities", null);
__decorate([
    (0, common_1.Get)(),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", Promise)
], BackupController.prototype, "list", null);
__decorate([
    (0, common_1.Put)('policy'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [PolicyDto, Object]),
    __metadata("design:returntype", Promise)
], BackupController.prototype, "policy", null);
__decorate([
    (0, common_1.Post)(),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BackupController.prototype, "create", null);
__decorate([
    (0, common_1.Post)(':id/verify'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", void 0)
], BackupController.prototype, "verify", null);
exports.BackupController = BackupController = __decorate([
    (0, common_1.Controller)('operations/backups'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)('admin'),
    __metadata("design:paramtypes", [typeorm_1.DataSource])
], BackupController);
//# sourceMappingURL=backup.controller.js.map