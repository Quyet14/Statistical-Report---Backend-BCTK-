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
exports.TaskLogsService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const task_log_entity_1 = require("./entities/task-log.entity");
let TaskLogsService = class TaskLogsService {
    taskLogsRepository;
    constructor(taskLogsRepository) {
        this.taskLogsRepository = taskLogsRepository;
    }
    checkTask(dto) {
        return this.taskLogsRepository.save(this.taskLogsRepository.create({
            taskId: dto.taskId,
            userId: dto.userId,
            logDate: new Date().toISOString().slice(0, 10),
            status: dto.status,
        }));
    }
    getStatsForPeriod(userId, periodType) {
        return {
            userId,
            periodType,
            periodValue: periodType === 'week' ? '2026-W37' : '2026-09',
            completedCount: 8,
            lateCount: 1,
            score: 92.5,
        };
    }
};
exports.TaskLogsService = TaskLogsService;
exports.TaskLogsService = TaskLogsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(task_log_entity_1.TaskLogEntity)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], TaskLogsService);
//# sourceMappingURL=task-logs.service.js.map