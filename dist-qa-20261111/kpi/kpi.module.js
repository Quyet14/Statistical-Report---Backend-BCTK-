"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.KpiModule = void 0;
const kpi_policy_controller_1 = require("./kpi-policy.controller");
const kpi_policy_service_1 = require("./kpi-policy.service");
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const kpi_controller_1 = require("./kpi.controller");
const kpi_service_1 = require("./kpi.service");
const kpi_score_entity_1 = require("./entities/kpi-score.entity");
const user_entity_1 = require("../users/entities/user.entity");
const task_entity_1 = require("../tasks/entities/task.entity");
let KpiModule = class KpiModule {
};
exports.KpiModule = KpiModule;
exports.KpiModule = KpiModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([kpi_score_entity_1.KpiScoreEntity, user_entity_1.UserEntity, task_entity_1.TaskEntity])],
        controllers: [kpi_controller_1.KpiController, kpi_policy_controller_1.KpiPolicyController],
        providers: [kpi_service_1.KpiService, kpi_policy_service_1.KpiPolicyService],
        exports: [kpi_service_1.KpiService],
    })
], KpiModule);
//# sourceMappingURL=kpi.module.js.map