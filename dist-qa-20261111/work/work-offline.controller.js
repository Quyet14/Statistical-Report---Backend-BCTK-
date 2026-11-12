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
exports.WorkOfflineController = void 0;
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../common/guards/roles.guard");
const work_offline_service_1 = require("./work-offline.service");
class SnapshotDto {
    taskIds;
}
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(50),
    (0, class_validator_1.ArrayUnique)(),
    (0, class_validator_1.IsInt)({ each: true }),
    (0, class_validator_1.Min)(1, { each: true }),
    __metadata("design:type", Array)
], SnapshotDto.prototype, "taskIds", void 0);
class ChangeDto {
    id;
    completed;
}
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], ChangeDto.prototype, "id", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], ChangeDto.prototype, "completed", void 0);
class SyncDto {
    snapshotProof;
    changes;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(4000),
    __metadata("design:type", String)
], SyncDto.prototype, "snapshotProof", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(100),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => ChangeDto),
    __metadata("design:type", Array)
], SyncDto.prototype, "changes", void 0);
let WorkOfflineController = class WorkOfflineController {
    service;
    constructor(service) {
        this.service = service;
    }
    capabilities() {
        return { enabled: (0, work_offline_service_1.offlineEnabled)(), maxTasks: 50, retentionHours: 24 };
    }
    prepare(dto, req) {
        return this.service.prepare(dto.taskIds, req.user);
    }
    sync(id, dto, req) {
        return this.service.sync(id, dto.snapshotProof, dto.changes, req.user);
    }
};
exports.WorkOfflineController = WorkOfflineController;
__decorate([
    (0, common_1.Get)('capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], WorkOfflineController.prototype, "capabilities", null);
__decorate([
    (0, common_1.Post)('snapshot'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [SnapshotDto, Object]),
    __metadata("design:returntype", void 0)
], WorkOfflineController.prototype, "prepare", null);
__decorate([
    (0, common_1.Post)('tasks/:id/sync'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, SyncDto, Object]),
    __metadata("design:returntype", void 0)
], WorkOfflineController.prototype, "sync", null);
exports.WorkOfflineController = WorkOfflineController = __decorate([
    (0, common_1.Controller)('work/offline'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [work_offline_service_1.WorkOfflineService])
], WorkOfflineController);
//# sourceMappingURL=work-offline.controller.js.map