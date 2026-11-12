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
exports.WorkController = void 0;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../common/guards/roles.guard");
const roles_decorator_1 = require("../common/decorators/roles.decorator");
const work_service_1 = require("./work.service");
class ReviewDto {
    action;
    reason;
}
__decorate([
    (0, class_validator_1.IsIn)(['submit', 'approve', 'reject', 'reopen']),
    __metadata("design:type", String)
], ReviewDto.prototype, "action", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", String)
], ReviewDto.prototype, "reason", void 0);
class ReviewerDto {
    reviewerId;
}
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], ReviewerDto.prototype, "reviewerId", void 0);
class TemplateDto {
    title;
    assigneeId;
    reviewerId;
    cadence;
    startDate;
    priority;
    checklist;
    active;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 255),
    __metadata("design:type", String)
], TemplateDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], TemplateDto.prototype, "assigneeId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], TemplateDto.prototype, "reviewerId", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['daily', 'weekly', 'monthly']),
    __metadata("design:type", String)
], TemplateDto.prototype, "cadence", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], TemplateDto.prototype, "startDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['low', 'medium', 'high']),
    __metadata("design:type", String)
], TemplateDto.prototype, "priority", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.IsString)({ each: true }),
    __metadata("design:type", Array)
], TemplateDto.prototype, "checklist", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], TemplateDto.prototype, "active", void 0);
let WorkController = class WorkController {
    work;
    constructor(work) {
        this.work = work;
    }
    capabilities() {
        return { enabled: this.work.enabled() };
    }
    page(req, query) {
        return this.work.page(req.user, query);
    }
    lookups(req) {
        return this.work.lookups(req.user);
    }
    activity(req, query) {
        return this.work.activity(req.user, query);
    }
    templates(req) {
        return this.work.templates(req.user);
    }
    createTemplate(req, dto) {
        return this.work.saveTemplate(undefined, dto, req.user);
    }
    updateTemplate(id, req, dto) {
        return this.work.saveTemplate(id, dto, req.user);
    }
    generate(req) {
        return this.work.generateDue(req.user);
    }
    reviewer(id, req, dto) {
        return this.work.configureReview(id, dto.reviewerId, req.user);
    }
    review(id, req, dto) {
        return this.work.review(id, dto.action, dto.reason, req.user);
    }
    restore(id, req) {
        return this.work.restore(id, req.user);
    }
};
exports.WorkController = WorkController;
__decorate([
    (0, common_1.Get)('capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], WorkController.prototype, "capabilities", null);
__decorate([
    (0, common_1.Get)('tasks'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], WorkController.prototype, "page", null);
__decorate([
    (0, common_1.Get)('lookups'),
    (0, roles_decorator_1.Roles)('admin', 'manager', 'leader'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], WorkController.prototype, "lookups", null);
__decorate([
    (0, common_1.Get)('activity'),
    (0, roles_decorator_1.Roles)('admin', 'manager'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], WorkController.prototype, "activity", null);
__decorate([
    (0, common_1.Get)('templates'),
    (0, roles_decorator_1.Roles)('admin', 'manager', 'leader'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], WorkController.prototype, "templates", null);
__decorate([
    (0, common_1.Post)('templates'),
    (0, roles_decorator_1.Roles)('admin', 'manager', 'leader'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, TemplateDto]),
    __metadata("design:returntype", void 0)
], WorkController.prototype, "createTemplate", null);
__decorate([
    (0, common_1.Put)('templates/:id'),
    (0, roles_decorator_1.Roles)('admin', 'manager', 'leader'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, TemplateDto]),
    __metadata("design:returntype", void 0)
], WorkController.prototype, "updateTemplate", null);
__decorate([
    (0, common_1.Post)('generate'),
    (0, roles_decorator_1.Roles)('admin', 'manager', 'leader'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], WorkController.prototype, "generate", null);
__decorate([
    (0, common_1.Post)('tasks/:id/reviewer'),
    (0, roles_decorator_1.Roles)('admin', 'manager', 'leader'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, ReviewerDto]),
    __metadata("design:returntype", void 0)
], WorkController.prototype, "reviewer", null);
__decorate([
    (0, common_1.Post)('tasks/:id/review'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, ReviewDto]),
    __metadata("design:returntype", void 0)
], WorkController.prototype, "review", null);
__decorate([
    (0, common_1.Post)('tasks/:id/restore'),
    (0, roles_decorator_1.Roles)('admin', 'manager', 'leader'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], WorkController.prototype, "restore", null);
exports.WorkController = WorkController = __decorate([
    (0, common_1.Controller)('work'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [work_service_1.WorkService])
], WorkController);
//# sourceMappingURL=work.controller.js.map