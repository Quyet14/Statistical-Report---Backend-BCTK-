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
exports.WorkCollaborationController = void 0;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../common/guards/roles.guard");
const roles_decorator_1 = require("../common/decorators/roles.decorator");
const work_collaboration_service_1 = require("./work-collaboration.service");
const work_service_1 = require("./work.service");
const work_collaboration_policy_1 = require("./work-collaboration-policy");
class ParticipantsDto {
    userIds;
}
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.ArrayUnique)(),
    (0, class_validator_1.IsInt)({ each: true }),
    (0, class_validator_1.Min)(1, { each: true }),
    __metadata("design:type", Array)
], ParticipantsDto.prototype, "userIds", void 0);
class ApprovalsDto {
    reviewerIds;
}
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(5),
    (0, class_validator_1.ArrayUnique)(),
    (0, class_validator_1.IsInt)({ each: true }),
    (0, class_validator_1.Min)(1, { each: true }),
    __metadata("design:type", Array)
], ApprovalsDto.prototype, "reviewerIds", void 0);
class FieldDto {
    type;
    min;
    max;
}
__decorate([
    (0, class_validator_1.IsIn)(['tick', 'number', 'signature']),
    __metadata("design:type", String)
], FieldDto.prototype, "type", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-1000000000),
    (0, class_validator_1.Max)(1000000000),
    __metadata("design:type", Number)
], FieldDto.prototype, "min", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-1000000000),
    (0, class_validator_1.Max)(1000000000),
    __metadata("design:type", Number)
], FieldDto.prototype, "max", void 0);
class ValueDto {
    value;
    sign;
    completed;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(-1000000000),
    (0, class_validator_1.Max)(1000000000),
    __metadata("design:type", Number)
], ValueDto.prototype, "value", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], ValueDto.prototype, "sign", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], ValueDto.prototype, "completed", void 0);
class CommentDto {
    body;
    mentions;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 2000),
    __metadata("design:type", String)
], CommentDto.prototype, "body", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.ArrayUnique)(),
    (0, class_validator_1.IsInt)({ each: true }),
    (0, class_validator_1.Min)(1, { each: true }),
    __metadata("design:type", Array)
], CommentDto.prototype, "mentions", void 0);
let WorkCollaborationController = class WorkCollaborationController {
    service;
    work;
    constructor(service, work) {
        this.service = service;
        this.work = work;
    }
    capabilities() {
        return { enabled: (0, work_collaboration_policy_1.collaborationEnabled)() };
    }
    details(id, req) {
        return this.service.details(id, req.user);
    }
    participants(id, dto, req) {
        return this.service.participants(id, dto.userIds, req.user);
    }
    approvals(id, dto, req) {
        return this.service.approvals(id, dto.reviewerIds, req.user);
    }
    field(id, itemId, dto, req) {
        return this.service.field(id, itemId, dto, req.user);
    }
    value(id, itemId, dto, req) {
        if (!(0, work_collaboration_policy_1.collaborationEnabled)())
            throw new common_1.ServiceUnavailableException('Cộng tác chưa được bật');
        return this.work.checklist(id, itemId, dto, req.user);
    }
    comments(id, page, req) {
        return this.service.comments(id, req.user, page);
    }
    comment(id, dto, req) {
        return this.service.comment(id, dto.body, dto.mentions, req.user);
    }
    remove(id, commentId, req) {
        return this.service.removeComment(id, commentId, req.user);
    }
};
exports.WorkCollaborationController = WorkCollaborationController;
__decorate([
    (0, common_1.Get)('capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], WorkCollaborationController.prototype, "capabilities", null);
__decorate([
    (0, common_1.Get)('tasks/:id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], WorkCollaborationController.prototype, "details", null);
__decorate([
    (0, common_1.Put)('tasks/:id/participants'),
    (0, roles_decorator_1.Roles)('admin', 'manager', 'leader'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, ParticipantsDto, Object]),
    __metadata("design:returntype", void 0)
], WorkCollaborationController.prototype, "participants", null);
__decorate([
    (0, common_1.Put)('tasks/:id/approvals'),
    (0, roles_decorator_1.Roles)('admin', 'manager', 'leader'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, ApprovalsDto, Object]),
    __metadata("design:returntype", void 0)
], WorkCollaborationController.prototype, "approvals", null);
__decorate([
    (0, common_1.Put)('tasks/:id/fields/:itemId'),
    (0, roles_decorator_1.Roles)('admin', 'manager', 'leader'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Param)('itemId', common_1.ParseIntPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Number, FieldDto, Object]),
    __metadata("design:returntype", void 0)
], WorkCollaborationController.prototype, "field", null);
__decorate([
    (0, common_1.Post)('tasks/:id/fields/:itemId/value'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Param)('itemId', common_1.ParseIntPipe)),
    __param(2, (0, common_1.Body)()),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Number, ValueDto, Object]),
    __metadata("design:returntype", void 0)
], WorkCollaborationController.prototype, "value", null);
__decorate([
    (0, common_1.Get)('tasks/:id/comments'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Query)('page')),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Number, Object]),
    __metadata("design:returntype", void 0)
], WorkCollaborationController.prototype, "comments", null);
__decorate([
    (0, common_1.Post)('tasks/:id/comments'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, CommentDto, Object]),
    __metadata("design:returntype", void 0)
], WorkCollaborationController.prototype, "comment", null);
__decorate([
    (0, common_1.Delete)('tasks/:id/comments/:commentId'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Param)('commentId', common_1.ParseIntPipe)),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Number, Object]),
    __metadata("design:returntype", void 0)
], WorkCollaborationController.prototype, "remove", null);
exports.WorkCollaborationController = WorkCollaborationController = __decorate([
    (0, common_1.Controller)('work/collaboration'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [work_collaboration_service_1.WorkCollaborationService,
        work_service_1.WorkService])
], WorkCollaborationController);
//# sourceMappingURL=work-collaboration.controller.js.map