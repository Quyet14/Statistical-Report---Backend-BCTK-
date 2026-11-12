"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TaskLogsModule = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const task_logs_controller_1 = require("./task-logs.controller");
const task_logs_service_1 = require("./task-logs.service");
const task_log_entity_1 = require("./entities/task-log.entity");
let TaskLogsModule = class TaskLogsModule {
};
exports.TaskLogsModule = TaskLogsModule;
exports.TaskLogsModule = TaskLogsModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([task_log_entity_1.TaskLogEntity])],
        controllers: [task_logs_controller_1.TaskLogsController],
        providers: [task_logs_service_1.TaskLogsService],
        exports: [task_logs_service_1.TaskLogsService],
    })
], TaskLogsModule);
//# sourceMappingURL=task-logs.module.js.map