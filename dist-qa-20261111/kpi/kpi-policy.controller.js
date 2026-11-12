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
exports.KpiPolicyController = void 0;
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../common/guards/roles.guard");
const roles_decorator_1 = require("../common/decorators/roles.decorator");
const kpi_policy_service_1 = require("./kpi-policy.service");
const kpi_service_1 = require("./kpi.service");
class ConfigDto {
    completionWeight;
    onTimeWeight;
    volumeWeight;
    target;
    low;
    medium;
    high;
}
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(100),
    __metadata("design:type", Number)
], ConfigDto.prototype, "completionWeight", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(100),
    __metadata("design:type", Number)
], ConfigDto.prototype, "onTimeWeight", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(100),
    __metadata("design:type", Number)
], ConfigDto.prototype, "volumeWeight", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(100000),
    __metadata("design:type", Number)
], ConfigDto.prototype, "target", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.25),
    (0, class_validator_1.Max)(10),
    __metadata("design:type", Number)
], ConfigDto.prototype, "low", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.25),
    (0, class_validator_1.Max)(10),
    __metadata("design:type", Number)
], ConfigDto.prototype, "medium", void 0);
__decorate([
    (0, class_validator_1.IsNumber)(),
    (0, class_validator_1.Min)(0.25),
    (0, class_validator_1.Max)(10),
    __metadata("design:type", Number)
], ConfigDto.prototype, "high", void 0);
class PolicyDto {
    title;
    departmentId;
    position;
    periodType;
    effectiveFrom;
    config;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 150),
    __metadata("design:type", String)
], PolicyDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    __metadata("design:type", Number)
], PolicyDto.prototype, "departmentId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], PolicyDto.prototype, "position", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['week', 'month', 'quarter', 'year']),
    __metadata("design:type", String)
], PolicyDto.prototype, "periodType", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], PolicyDto.prototype, "effectiveFrom", void 0);
__decorate([
    (0, class_validator_1.IsDefined)(),
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => ConfigDto),
    __metadata("design:type", ConfigDto)
], PolicyDto.prototype, "config", void 0);
class PositionDto {
    position;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(100),
    __metadata("design:type", String)
], PositionDto.prototype, "position", void 0);
class FreezeDto {
    period;
    date;
}
__decorate([
    (0, class_validator_1.IsIn)(['week', 'month', 'quarter', 'year']),
    __metadata("design:type", String)
], FreezeDto.prototype, "period", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    __metadata("design:type", String)
], FreezeDto.prototype, "date", void 0);
let KpiPolicyController = class KpiPolicyController {
    policies;
    kpi;
    constructor(policies, kpi) {
        this.policies = policies;
        this.kpi = kpi;
    }
    capabilities() {
        return {
            policies: this.policies.enabled(),
            history: this.policies.enabled(),
        };
    }
    list(req) {
        return this.policies.list(req.user);
    }
    save(req, dto) {
        return this.policies.save(req.user, dto);
    }
    assign(req, id, dto) {
        return this.policies.assign(req.user, id, dto.position);
    }
    async history(req, id) {
        await this.kpi.getUserKpi(id, 'month', req.user);
        return this.policies.history(id);
    }
    async freeze(req, dto) {
        const rows = await this.kpi.getRanking(dto.period, req.user, dto.date);
        return this.policies.freeze(req.user, dto.period, dto.date, rows);
    }
};
exports.KpiPolicyController = KpiPolicyController;
__decorate([
    (0, common_1.Get)('capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], KpiPolicyController.prototype, "capabilities", null);
__decorate([
    (0, common_1.Get)('policies'),
    (0, roles_decorator_1.Roles)('admin', 'manager'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], KpiPolicyController.prototype, "list", null);
__decorate([
    (0, common_1.Post)('policies'),
    (0, roles_decorator_1.Roles)('admin', 'manager'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, PolicyDto]),
    __metadata("design:returntype", void 0)
], KpiPolicyController.prototype, "save", null);
__decorate([
    (0, common_1.Put)('assignments/:id'),
    (0, roles_decorator_1.Roles)('admin', 'manager'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Number, PositionDto]),
    __metadata("design:returntype", void 0)
], KpiPolicyController.prototype, "assign", null);
__decorate([
    (0, common_1.Get)('history/:id'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Number]),
    __metadata("design:returntype", Promise)
], KpiPolicyController.prototype, "history", null);
__decorate([
    (0, common_1.Post)('snapshots'),
    (0, roles_decorator_1.Roles)('admin'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, FreezeDto]),
    __metadata("design:returntype", Promise)
], KpiPolicyController.prototype, "freeze", null);
exports.KpiPolicyController = KpiPolicyController = __decorate([
    (0, common_1.Controller)('kpi'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [kpi_policy_service_1.KpiPolicyService,
        kpi_service_1.KpiService])
], KpiPolicyController);
//# sourceMappingURL=kpi-policy.controller.js.map