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
exports.AdvancedOperationsController = void 0;
const common_1 = require("@nestjs/common");
const roles_decorator_1 = require("../common/decorators/roles.decorator");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../common/guards/roles.guard");
const advanced_operations_dto_1 = require("./advanced-operations.dto");
const advanced_operations_service_1 = require("./advanced-operations.service");
let AdvancedOperationsController = class AdvancedOperationsController {
    operations;
    constructor(operations) {
        this.operations = operations;
    }
    capabilities() {
        return this.operations.capabilities();
    }
    alerts(req) {
        return this.operations.alerts(req.user);
    }
    markAlertAsRead(id, req) {
        return this.operations.markAlertAsRead(id, req.user);
    }
    list(req, kind) {
        return this.operations.list(req.user, kind);
    }
    create(req, dto) {
        return this.operations.save(undefined, req.user, dto);
    }
    update(id, req, dto) {
        return this.operations.save(id, req.user, dto);
    }
    updateStatus(id, req, status) {
        return this.operations.updateStatus(id, req.user, status);
    }
    versions(id, req) {
        return this.operations.versions(id, req.user);
    }
    automationRuns(id, req) {
        return this.operations.automationRuns(id, req.user);
    }
    shiftTasks(id, req) {
        return this.operations.shiftTasks(id, req.user);
    }
    acknowledgements(id, req) {
        return this.operations.acknowledgements(id, req.user);
    }
    acknowledge(id, req) {
        return this.operations.acknowledge(id, req.user);
    }
    submitSurveyResponse(id, req, dto) {
        return this.operations.submitSurveyResponse(id, req.user, dto.answers);
    }
    surveyResponses(id, req) {
        return this.operations.surveyResponses(id, req.user);
    }
};
exports.AdvancedOperationsController = AdvancedOperationsController;
__decorate([
    (0, common_1.Get)('capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AdvancedOperationsController.prototype, "capabilities", null);
__decorate([
    (0, common_1.Get)('alerts'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AdvancedOperationsController.prototype, "alerts", null);
__decorate([
    (0, common_1.Patch)('alerts/:id/read'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], AdvancedOperationsController.prototype, "markAlertAsRead", null);
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('kind')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], AdvancedOperationsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(),
    (0, roles_decorator_1.Roles)('admin', 'manager'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, advanced_operations_dto_1.SaveAdvancedRecordDto]),
    __metadata("design:returntype", void 0)
], AdvancedOperationsController.prototype, "create", null);
__decorate([
    (0, common_1.Put)(':id'),
    (0, roles_decorator_1.Roles)('admin', 'manager'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, advanced_operations_dto_1.SaveAdvancedRecordDto]),
    __metadata("design:returntype", void 0)
], AdvancedOperationsController.prototype, "update", null);
__decorate([
    (0, common_1.Patch)(':id/status'),
    (0, roles_decorator_1.Roles)('admin', 'manager'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Body)('status')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, String]),
    __metadata("design:returntype", void 0)
], AdvancedOperationsController.prototype, "updateStatus", null);
__decorate([
    (0, common_1.Get)(':id/versions'),
    (0, roles_decorator_1.Roles)('admin', 'manager'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], AdvancedOperationsController.prototype, "versions", null);
__decorate([
    (0, common_1.Get)(':id/runs'),
    (0, roles_decorator_1.Roles)('admin', 'manager'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], AdvancedOperationsController.prototype, "automationRuns", null);
__decorate([
    (0, common_1.Get)(':id/shift-tasks'),
    (0, roles_decorator_1.Roles)('admin', 'manager'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], AdvancedOperationsController.prototype, "shiftTasks", null);
__decorate([
    (0, common_1.Get)(':id/acknowledgements'),
    (0, roles_decorator_1.Roles)('admin', 'manager'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], AdvancedOperationsController.prototype, "acknowledgements", null);
__decorate([
    (0, common_1.Post)(':id/acknowledge'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], AdvancedOperationsController.prototype, "acknowledge", null);
__decorate([
    (0, common_1.Post)(':id/responses'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, advanced_operations_dto_1.SubmitSurveyResponseDto]),
    __metadata("design:returntype", void 0)
], AdvancedOperationsController.prototype, "submitSurveyResponse", null);
__decorate([
    (0, common_1.Get)(':id/responses'),
    (0, roles_decorator_1.Roles)('admin', 'manager'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], AdvancedOperationsController.prototype, "surveyResponses", null);
exports.AdvancedOperationsController = AdvancedOperationsController = __decorate([
    (0, common_1.Controller)('advanced-operations'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [advanced_operations_service_1.AdvancedOperationsService])
], AdvancedOperationsController);
//# sourceMappingURL=advanced-operations.controller.js.map