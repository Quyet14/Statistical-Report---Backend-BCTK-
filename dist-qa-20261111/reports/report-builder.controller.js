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
exports.ReportDeliveryWorker = exports.ReportBuilderController = void 0;
const common_1 = require("@nestjs/common");
const class_transformer_1 = require("class-transformer");
const class_validator_1 = require("class-validator");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../common/guards/roles.guard");
const roles_decorator_1 = require("../common/decorators/roles.decorator");
const report_builder_service_1 = require("./report-builder.service");
class ConfigDto {
    period;
    scope;
    scopeId;
    columns;
    status;
    priority;
}
__decorate([
    (0, class_validator_1.IsIn)(['day', 'week', 'month', 'quarter', 'year']),
    __metadata("design:type", String)
], ConfigDto.prototype, "period", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['company', 'department', 'branch', 'user']),
    __metadata("design:type", String)
], ConfigDto.prototype, "scope", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], ConfigDto.prototype, "scopeId", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(9),
    (0, class_validator_1.ArrayUnique)(),
    (0, class_validator_1.IsIn)([
        'id',
        'title',
        'assignee',
        'department',
        'status',
        'priority',
        'dueDate',
        'progress',
        'completedAt',
    ], { each: true }),
    __metadata("design:type", Array)
], ConfigDto.prototype, "columns", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['todo', 'doing', 'done']),
    __metadata("design:type", String)
], ConfigDto.prototype, "status", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['low', 'medium', 'high']),
    __metadata("design:type", String)
], ConfigDto.prototype, "priority", void 0);
class TemplateDto {
    title;
    config;
    version;
    active;
}
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MinLength)(3),
    (0, class_validator_1.MaxLength)(160),
    __metadata("design:type", String)
], TemplateDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.ValidateNested)(),
    (0, class_transformer_1.Type)(() => ConfigDto),
    __metadata("design:type", ConfigDto)
], TemplateDto.prototype, "config", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], TemplateDto.prototype, "version", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], TemplateDto.prototype, "active", void 0);
class ScheduleDto {
    templateId;
    recipients;
    hourVN;
    active;
    version;
}
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], ScheduleDto.prototype, "templateId", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(20),
    (0, class_validator_1.ArrayUnique)(),
    (0, class_validator_1.IsInt)({ each: true }),
    (0, class_validator_1.Min)(1, { each: true }),
    __metadata("design:type", Array)
], ScheduleDto.prototype, "recipients", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(0),
    (0, class_validator_1.Max)(23),
    __metadata("design:type", Number)
], ScheduleDto.prototype, "hourVN", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], ScheduleDto.prototype, "active", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], ScheduleDto.prototype, "version", void 0);
let ReportBuilderController = class ReportBuilderController {
    service;
    constructor(service) {
        this.service = service;
    }
    capabilities() {
        return { enabled: (0, report_builder_service_1.builderEnabled)() };
    }
    list(req) {
        return this.service.list(req.user);
    }
    create(dto, req) {
        return this.service.save(null, dto, req.user);
    }
    update(id, dto, req) {
        return this.service.save(id, dto, req.user);
    }
    preview(id, date, page = '1', req) {
        return this.service.preview(id, date, Number(page), req.user);
    }
    export(id, date, req) {
        return this.service.preview(id, date, 1, req.user, true);
    }
    schedules(req) {
        return this.service.schedules(req.user);
    }
    schedule(dto, req) {
        return this.service.saveSchedule(null, dto, req.user);
    }
    updateSchedule(id, dto, req) {
        return this.service.saveSchedule(id, dto, req.user);
    }
};
exports.ReportBuilderController = ReportBuilderController;
__decorate([
    (0, common_1.Get)('capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], ReportBuilderController.prototype, "capabilities", null);
__decorate([
    (0, common_1.Get)('templates'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ReportBuilderController.prototype, "list", null);
__decorate([
    (0, common_1.Post)('templates'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [TemplateDto, Object]),
    __metadata("design:returntype", void 0)
], ReportBuilderController.prototype, "create", null);
__decorate([
    (0, common_1.Put)('templates/:id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, TemplateDto, Object]),
    __metadata("design:returntype", void 0)
], ReportBuilderController.prototype, "update", null);
__decorate([
    (0, common_1.Get)('templates/:id/preview'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Query)('date')),
    __param(2, (0, common_1.Query)('page')),
    __param(3, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, Object, Object]),
    __metadata("design:returntype", void 0)
], ReportBuilderController.prototype, "preview", null);
__decorate([
    (0, common_1.Get)('templates/:id/export'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Query)('date')),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, Object, Object]),
    __metadata("design:returntype", void 0)
], ReportBuilderController.prototype, "export", null);
__decorate([
    (0, common_1.Get)('schedules'),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ReportBuilderController.prototype, "schedules", null);
__decorate([
    (0, common_1.Post)('schedules'),
    __param(0, (0, common_1.Body)()),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [ScheduleDto, Object]),
    __metadata("design:returntype", void 0)
], ReportBuilderController.prototype, "schedule", null);
__decorate([
    (0, common_1.Put)('schedules/:id'),
    __param(0, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(1, (0, common_1.Body)()),
    __param(2, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Number, ScheduleDto, Object]),
    __metadata("design:returntype", void 0)
], ReportBuilderController.prototype, "updateSchedule", null);
exports.ReportBuilderController = ReportBuilderController = __decorate([
    (0, common_1.Controller)('reports/builder'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    (0, roles_decorator_1.Roles)('admin'),
    __metadata("design:paramtypes", [report_builder_service_1.ReportBuilderService])
], ReportBuilderController);
let ReportDeliveryWorker = class ReportDeliveryWorker {
    service;
    timer;
    running = false;
    constructor(service) {
        this.service = service;
    }
    onModuleInit() {
        this.timer = setInterval(() => {
            if (this.running)
                return;
            this.running = true;
            void this.service
                .tick()
                .catch(() => {
                console.error('CareOps scheduled report worker failed; no payload logged.');
            })
                .finally(() => {
                this.running = false;
            });
        }, 60000);
        this.timer.unref();
    }
    onModuleDestroy() {
        if (this.timer)
            clearInterval(this.timer);
    }
};
exports.ReportDeliveryWorker = ReportDeliveryWorker;
exports.ReportDeliveryWorker = ReportDeliveryWorker = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [report_builder_service_1.ReportBuilderService])
], ReportDeliveryWorker);
//# sourceMappingURL=report-builder.controller.js.map