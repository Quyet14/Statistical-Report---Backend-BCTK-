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
exports.TaskDependenciesController = exports.DependenciesDto = void 0;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../common/guards/roles.guard");
const roles_decorator_1 = require("../common/decorators/roles.decorator");
const task_dependencies_service_1 = require("./task-dependencies.service");
const task_dependencies_1 = require("./task-dependencies");
class DependenciesDto {
    dependencyIds;
}
exports.DependenciesDto = DependenciesDto;
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMaxSize)(50),
    (0, class_validator_1.ArrayUnique)(),
    (0, class_validator_1.IsInt)({ each: true }),
    (0, class_validator_1.Min)(1, { each: true }),
    __metadata("design:type", Array)
], DependenciesDto.prototype, "dependencyIds", void 0);
let TaskDependenciesController = class TaskDependenciesController {
    dependencies;
    constructor(dependencies) {
        this.dependencies = dependencies;
    }
    capabilities() {
        return { enabled: (0, task_dependencies_1.dependenciesEnabled)() };
    }
    get(id, req) {
        return this.dependencies.get(id, req.user);
    }
    save(id, dto, req) {
        return this.dependencies.save(id, dto.dependencyIds, req.user);
    }
};
exports.TaskDependenciesController = TaskDependenciesController;
__decorate([
    (0, common_1.Get)('dependencies/capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], TaskDependenciesController.prototype, "capabilities", null);
__decorate([
    (0, common_1.Get)('tasks/:id/dependencies'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object]),
    __metadata("design:returntype", void 0)
], TaskDependenciesController.prototype, "get", null);
__decorate([
    (0, common_1.Put)('tasks/:id/dependencies'),
    (0, roles_decorator_1.Roles)('admin', 'manager', 'leader'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, DependenciesDto, Object]),
    __metadata("design:returntype", void 0)
], TaskDependenciesController.prototype, "save", null);
exports.TaskDependenciesController = TaskDependenciesController = __decorate([
    (0, common_1.Controller)('work'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [task_dependencies_service_1.TaskDependenciesService])
], TaskDependenciesController);
//# sourceMappingURL=task-dependencies.controller.js.map