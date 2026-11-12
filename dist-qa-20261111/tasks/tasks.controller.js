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
exports.TasksController = void 0;
const work_collaboration_policy_1 = require("../work/work-collaboration-policy");
const common_1 = require("@nestjs/common");
const platform_express_1 = require("@nestjs/platform-express");
const roles_decorator_1 = require("../common/decorators/roles.decorator");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../common/guards/roles.guard");
const tasks_service_1 = require("./tasks.service");
const create_task_dto_1 = require("./dto/create-task.dto");
const update_task_dto_1 = require("./dto/update-task.dto");
const create_checklist_item_dto_1 = require("./dto/create-checklist-item.dto");
const update_checklist_item_dto_1 = require("./dto/update-checklist-item.dto");
const task_evidence_service_1 = require("./task-evidence.service");
let TasksController = class TasksController {
    tasksService;
    evidence;
    constructor(tasksService, evidence) {
        this.tasksService = tasksService;
        this.evidence = evidence;
    }
    evidenceCapabilities() {
        return this.evidence.capabilities();
    }
    listAttachments(id, req) {
        return this.evidence.list(id, req.user);
    }
    addAttachment(id, file, req) {
        if (!file)
            throw new common_1.BadRequestException('Thiếu file minh chứng');
        return this.evidence.add(id, file, req.user);
    }
    async downloadAttachment(id, attachmentId, req) {
        const file = await this.evidence.download(id, attachmentId, req.user);
        return new common_1.StreamableFile(file.stream, {
            type: file.mimeType,
            disposition: `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
        });
    }
    deleteAttachment(id, attachmentId, req) {
        return this.evidence.remove(id, attachmentId, req.user);
    }
    findAll(req, assigneeId) {
        const filter = ['admin', 'manager', 'leader', 'viewer'].includes(req.user.role)
            ? assigneeId
                ? +assigneeId
                : undefined
            : (0, work_collaboration_policy_1.collaborationEnabled)()
                ? undefined
                : req.user.id;
        return this.tasksService.findAll(req.user, filter);
    }
    getMyTasks(req) {
        return this.tasksService.getMine(req.user);
    }
    async findOne(id, req) {
        const task = await this.tasksService.findOne(+id, req.user);
        if (req.user.role === 'staff' &&
            task.assigneeId !== req.user.id &&
            !task.isParticipant) {
            throw new common_1.ForbiddenException('Bạn không có quyền xem task này');
        }
        return task;
    }
    create(dto, req) {
        return this.tasksService.create(dto, req.user);
    }
    async update(id, dto, req) {
        return this.tasksService.update(+id, dto, req.user);
    }
    async remove(id, req) {
        return this.tasksService.remove(+id, req.user);
    }
    addChecklist(id, dto, req) {
        return this.tasksService.addChecklistItem(+id, req.user, dto);
    }
    updateChecklist(id, itemId, dto, req) {
        return this.tasksService.updateChecklistItem(+id, +itemId, req.user, dto);
    }
};
exports.TasksController = TasksController;
__decorate([
    (0, common_1.Get)('evidence/capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], TasksController.prototype, "evidenceCapabilities", null);
__decorate([
    (0, common_1.Get)(':id/attachments'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], TasksController.prototype, "listAttachments", null);
__decorate([
    (0, common_1.Post)(':id/attachments'),
    (0, common_1.UseInterceptors)((0, platform_express_1.FileInterceptor)('file', { limits: { fileSize: 5 * 1024 * 1024 } })),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.UploadedFile)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, Object]),
    __metadata("design:returntype", void 0)
], TasksController.prototype, "addAttachment", null);
__decorate([
    (0, common_1.Get)(':id/attachments/:attachmentId/file'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Param)('attachmentId', common_1.ParseIntPipe)),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Number, Object]),
    __metadata("design:returntype", Promise)
], TasksController.prototype, "downloadAttachment", null);
__decorate([
    (0, common_1.Delete)(':id/attachments/:attachmentId'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Param)('attachmentId', common_1.ParseIntPipe)),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Number, Object]),
    __metadata("design:returntype", void 0)
], TasksController.prototype, "deleteAttachment", null);
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('assigneeId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], TasksController.prototype, "findAll", null);
__decorate([
    (0, common_1.Get)('mine'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], TasksController.prototype, "getMyTasks", null);
__decorate([
    (0, common_1.Get)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], TasksController.prototype, "findOne", null);
__decorate([
    (0, common_1.Post)(),
    (0, roles_decorator_1.Roles)('admin', 'manager', 'leader'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [create_task_dto_1.CreateTaskDto, Object]),
    __metadata("design:returntype", void 0)
], TasksController.prototype, "create", null);
__decorate([
    (0, common_1.Patch)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, update_task_dto_1.UpdateTaskDto, Object]),
    __metadata("design:returntype", Promise)
], TasksController.prototype, "update", null);
__decorate([
    (0, common_1.Delete)(':id'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], TasksController.prototype, "remove", null);
__decorate([
    (0, common_1.Post)(':id/checklist'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, create_checklist_item_dto_1.CreateChecklistItemDto, Object]),
    __metadata("design:returntype", void 0)
], TasksController.prototype, "addChecklist", null);
__decorate([
    (0, common_1.Patch)(':id/checklist/:itemId'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Param)('itemId')),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, update_checklist_item_dto_1.UpdateChecklistItemDto, Object]),
    __metadata("design:returntype", void 0)
], TasksController.prototype, "updateChecklist", null);
exports.TasksController = TasksController = __decorate([
    (0, common_1.Controller)('tasks'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [tasks_service_1.TasksService,
        task_evidence_service_1.TaskEvidenceService])
], TasksController);
//# sourceMappingURL=tasks.controller.js.map