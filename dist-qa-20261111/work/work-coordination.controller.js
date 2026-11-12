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
exports.WorkCoordinationController = void 0;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../common/guards/roles.guard");
const roles_decorator_1 = require("../common/decorators/roles.decorator");
const work_coordination_service_1 = require("./work-coordination.service");
const work_coordination_policy_1 = require("./work-coordination-policy");
class ReasonDto {
    reason;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 1000),
    __metadata("design:type", String)
], ReasonDto.prototype, "reason", void 0);
class EstimateDto {
    minutes;
}
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(43200),
    __metadata("design:type", Number)
], EstimateDto.prototype, "minutes", void 0);
class TransferDto extends ReasonDto {
    receiverId;
}
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], TransferDto.prototype, "receiverId", void 0);
class HandoffDto extends TransferDto {
    taskIds;
}
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(200),
    (0, class_validator_1.ArrayUnique)(),
    (0, class_validator_1.IsInt)({ each: true }),
    (0, class_validator_1.Min)(1, { each: true }),
    __metadata("design:type", Array)
], HandoffDto.prototype, "taskIds", void 0);
class DecisionDto extends ReasonDto {
    action;
}
__decorate([
    (0, class_validator_1.IsIn)(['accept', 'reject', 'cancel']),
    __metadata("design:type", String)
], DecisionDto.prototype, "action", void 0);
let WorkCoordinationController = class WorkCoordinationController {
    coordination;
    constructor(coordination) {
        this.coordination = coordination;
    }
    capabilities() {
        return { enabled: (0, work_coordination_policy_1.coordinationEnabled)() };
    }
    details(id, req) {
        return this.coordination.details(id, req.user);
    }
    estimate(id, dto, req) {
        return this.coordination.estimate(id, dto.minutes, req.user);
    }
    start(id, req) {
        return this.coordination.start(id, req.user);
    }
    stop(req) {
        return this.coordination.stop(req.user);
    }
    requestReturn(id, dto, req) {
        return this.coordination.requestReturn(id, dto.reason, req.user);
    }
    resolveReturn(id, dto, req) {
        return this.coordination.resolveReturn(id, dto.reason, req.user);
    }
    transfer(id, dto, req) {
        return this.coordination.transfer(id, dto.receiverId, dto.reason, req.user);
    }
    handoffs(req, page) {
        return this.coordination.handoffs(req.user, page);
    }
    handoff(id, req) {
        return this.coordination.handoffDetail(id, req.user);
    }
    createHandoff(dto, req) {
        return this.coordination.createHandoff(dto.taskIds, dto.receiverId, dto.reason, req.user);
    }
    decision(id, dto, req) {
        return this.coordination.decideHandoff(id, dto.action, dto.reason, req.user);
    }
};
exports.WorkCoordinationController = WorkCoordinationController;
__decorate([
    (0, common_1.Get)('capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], WorkCoordinationController.prototype, "capabilities", null);
__decorate([
    (0, common_1.Get)('tasks/:id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], WorkCoordinationController.prototype, "details", null);
__decorate([
    (0, common_1.Put)('tasks/:id/estimate'),
    (0, roles_decorator_1.Roles)('admin', 'manager', 'leader'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, EstimateDto, Object]),
    __metadata("design:returntype", void 0)
], WorkCoordinationController.prototype, "estimate", null);
__decorate([
    (0, common_1.Post)('tasks/:id/start'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], WorkCoordinationController.prototype, "start", null);
__decorate([
    (0, common_1.Post)('timer/stop'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], WorkCoordinationController.prototype, "stop", null);
__decorate([
    (0, common_1.Post)('tasks/:id/return'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, ReasonDto, Object]),
    __metadata("design:returntype", void 0)
], WorkCoordinationController.prototype, "requestReturn", null);
__decorate([
    (0, common_1.Post)('tasks/:id/resolve-return'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, ReasonDto, Object]),
    __metadata("design:returntype", void 0)
], WorkCoordinationController.prototype, "resolveReturn", null);
__decorate([
    (0, common_1.Post)('tasks/:id/transfer'),
    (0, roles_decorator_1.Roles)('admin', 'manager', 'leader'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, TransferDto, Object]),
    __metadata("design:returntype", void 0)
], WorkCoordinationController.prototype, "transfer", null);
__decorate([
    (0, common_1.Get)('handoffs'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('page')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Number]),
    __metadata("design:returntype", void 0)
], WorkCoordinationController.prototype, "handoffs", null);
__decorate([
    (0, common_1.Get)('handoffs/:id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], WorkCoordinationController.prototype, "handoff", null);
__decorate([
    (0, common_1.Post)('handoffs'),
    (0, roles_decorator_1.Roles)('admin', 'manager', 'leader'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [HandoffDto, Object]),
    __metadata("design:returntype", void 0)
], WorkCoordinationController.prototype, "createHandoff", null);
__decorate([
    (0, common_1.Post)('handoffs/:id/decision'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, DecisionDto, Object]),
    __metadata("design:returntype", void 0)
], WorkCoordinationController.prototype, "decision", null);
exports.WorkCoordinationController = WorkCoordinationController = __decorate([
    (0, common_1.Controller)('work/coordination'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [work_coordination_service_1.WorkCoordinationService])
], WorkCoordinationController);
//# sourceMappingURL=work-coordination.controller.js.map