"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TasksModule = void 0;
const work_offline_controller_1 = require("../work/work-offline.controller");
const work_offline_service_1 = require("../work/work-offline.service");
const work_dashboard_controller_1 = require("../work/work-dashboard.controller");
const work_collaboration_service_1 = require("../work/work-collaboration.service");
const work_collaboration_controller_1 = require("../work/work-collaboration.controller");
const work_search_controller_1 = require("../work/work-search.controller");
const review_delegation_service_1 = require("../work/review-delegation.service");
const review_delegation_controller_1 = require("../work/review-delegation.controller");
const work_coordination_service_1 = require("../work/work-coordination.service");
const work_coordination_controller_1 = require("../work/work-coordination.controller");
const task_dependencies_service_1 = require("../work/task-dependencies.service");
const task_dependencies_controller_1 = require("../work/task-dependencies.controller");
const common_1 = require("@nestjs/common");
const work_service_1 = require("../work/work.service");
const work_controller_1 = require("../work/work.controller");
const typeorm_1 = require("@nestjs/typeorm");
const tasks_controller_1 = require("./tasks.controller");
const tasks_service_1 = require("./tasks.service");
const task_entity_1 = require("./entities/task.entity");
const task_checklist_item_entity_1 = require("./entities/task-checklist-item.entity");
const task_log_entity_1 = require("../task-logs/entities/task-log.entity");
const task_logs_service_1 = require("../task-logs/task-logs.service");
const user_entity_1 = require("../users/entities/user.entity");
const department_entity_1 = require("../departments/entities/department.entity");
const hospital_operations_controller_1 = require("../hospital-operations/hospital-operations.controller");
const hospital_operations_service_1 = require("../hospital-operations/hospital-operations.service");
const task_evidence_service_1 = require("./task-evidence.service");
let TasksModule = class TasksModule {
};
exports.TasksModule = TasksModule;
exports.TasksModule = TasksModule = __decorate([
    (0, common_1.Module)({
        imports: [
            typeorm_1.TypeOrmModule.forFeature([
                task_entity_1.TaskEntity,
                task_checklist_item_entity_1.TaskChecklistItemEntity,
                task_log_entity_1.TaskLogEntity,
                user_entity_1.UserEntity,
                department_entity_1.DepartmentEntity,
            ]),
        ],
        controllers: [
            work_offline_controller_1.WorkOfflineController,
            work_dashboard_controller_1.WorkDashboardController,
            work_collaboration_controller_1.WorkCollaborationController,
            work_search_controller_1.WorkSearchController,
            review_delegation_controller_1.ReviewDelegationController,
            work_coordination_controller_1.WorkCoordinationController,
            tasks_controller_1.TasksController,
            work_controller_1.WorkController,
            hospital_operations_controller_1.HospitalOperationsController,
            task_dependencies_controller_1.TaskDependenciesController,
        ],
        providers: [
            work_offline_service_1.WorkOfflineService,
            work_collaboration_service_1.WorkCollaborationService,
            review_delegation_service_1.ReviewDelegationService,
            work_coordination_service_1.WorkCoordinationService,
            task_dependencies_service_1.TaskDependenciesService,
            tasks_service_1.TasksService,
            task_evidence_service_1.TaskEvidenceService,
            task_logs_service_1.TaskLogsService,
            work_service_1.WorkService,
            hospital_operations_service_1.HospitalOperationsService,
        ],
        exports: [tasks_service_1.TasksService],
    })
], TasksModule);
//# sourceMappingURL=tasks.module.js.map