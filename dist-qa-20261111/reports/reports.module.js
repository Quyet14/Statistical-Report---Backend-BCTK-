"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReportsModule = void 0;
const backup_controller_1 = require("./backup.controller");
const report_builder_service_1 = require("./report-builder.service");
const report_builder_controller_1 = require("./report-builder.controller");
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const reports_controller_1 = require("./reports.controller");
const reports_service_1 = require("./reports.service");
const reports_cron_1 = require("./reports.cron");
const report_entity_1 = require("./entities/report.entity");
const task_entity_1 = require("../tasks/entities/task.entity");
let ReportsModule = class ReportsModule {
};
exports.ReportsModule = ReportsModule;
exports.ReportsModule = ReportsModule = __decorate([
    (0, common_1.Module)({
        imports: [typeorm_1.TypeOrmModule.forFeature([report_entity_1.ReportEntity, task_entity_1.TaskEntity])],
        controllers: [reports_controller_1.ReportsController, report_builder_controller_1.ReportBuilderController, backup_controller_1.BackupController],
        providers: [reports_service_1.ReportsService, reports_cron_1.ReportsCron, report_builder_service_1.ReportBuilderService, report_builder_controller_1.ReportDeliveryWorker],
        exports: [reports_service_1.ReportsService],
    })
], ReportsModule);
//# sourceMappingURL=reports.module.js.map