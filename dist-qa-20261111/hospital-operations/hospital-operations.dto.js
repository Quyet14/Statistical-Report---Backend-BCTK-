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
Object.defineProperty(exports, "__esModule", { value: true });
exports.EquipmentMaintenanceDto = exports.CreateInspectionDto = exports.InspectionResultDto = exports.EquipmentDto = exports.IncidentStatusDto = exports.CreateIncidentDto = exports.RequestStatusDto = exports.CreateDepartmentRequestDto = void 0;
const class_validator_1 = require("class-validator");
const class_transformer_1 = require("class-transformer");
const datePattern = /^\d{4}-\d{2}-\d{2}$/;
class CreateDepartmentRequestDto {
    sourceDepartmentId;
    targetDepartmentId;
    assigneeId;
    title;
    description;
    dueDate;
    priority;
}
exports.CreateDepartmentRequestDto = CreateDepartmentRequestDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateDepartmentRequestDto.prototype, "sourceDepartmentId", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateDepartmentRequestDto.prototype, "targetDepartmentId", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateDepartmentRequestDto.prototype, "assigneeId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 255),
    __metadata("design:type", String)
], CreateDepartmentRequestDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(4000),
    __metadata("design:type", String)
], CreateDepartmentRequestDto.prototype, "description", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(datePattern),
    __metadata("design:type", String)
], CreateDepartmentRequestDto.prototype, "dueDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['low', 'medium', 'high']),
    __metadata("design:type", String)
], CreateDepartmentRequestDto.prototype, "priority", void 0);
class RequestStatusDto {
    status;
    note;
}
exports.RequestStatusDto = RequestStatusDto;
__decorate([
    (0, class_validator_1.IsIn)(['accepted', 'in_progress', 'completed', 'rejected', 'cancelled']),
    __metadata("design:type", String)
], RequestStatusDto.prototype, "status", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", String)
], RequestStatusDto.prototype, "note", void 0);
class CreateIncidentDto {
    taskId;
    checklistItemId;
    assigneeId;
    title;
    description;
    severity;
    dueDate;
}
exports.CreateIncidentDto = CreateIncidentDto;
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateIncidentDto.prototype, "taskId", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateIncidentDto.prototype, "checklistItemId", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], CreateIncidentDto.prototype, "assigneeId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 255),
    __metadata("design:type", String)
], CreateIncidentDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 4000),
    __metadata("design:type", String)
], CreateIncidentDto.prototype, "description", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['low', 'medium', 'high', 'critical']),
    __metadata("design:type", String)
], CreateIncidentDto.prototype, "severity", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(datePattern),
    __metadata("design:type", String)
], CreateIncidentDto.prototype, "dueDate", void 0);
class IncidentStatusDto {
    status;
    resolutionNote;
}
exports.IncidentStatusDto = IncidentStatusDto;
__decorate([
    (0, class_validator_1.IsIn)(['in_progress', 'resolved', 'closed']),
    __metadata("design:type", String)
], IncidentStatusDto.prototype, "status", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", String)
], IncidentStatusDto.prototype, "resolutionNote", void 0);
class EquipmentDto {
    departmentId;
    assigneeId;
    assetCode;
    name;
    location;
    checklist;
    inspectionCadence;
    nextInspectionDate;
    maintenanceCadence;
    nextMaintenanceDate;
    active;
}
exports.EquipmentDto = EquipmentDto;
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], EquipmentDto.prototype, "departmentId", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], EquipmentDto.prototype, "assigneeId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 80),
    __metadata("design:type", String)
], EquipmentDto.prototype, "assetCode", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 255),
    __metadata("design:type", String)
], EquipmentDto.prototype, "name", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(255),
    __metadata("design:type", String)
], EquipmentDto.prototype, "location", void 0);
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(100),
    (0, class_validator_1.IsString)({ each: true }),
    __metadata("design:type", Array)
], EquipmentDto.prototype, "checklist", void 0);
__decorate([
    (0, class_validator_1.IsIn)(['daily', 'weekly', 'monthly']),
    __metadata("design:type", String)
], EquipmentDto.prototype, "inspectionCadence", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(datePattern),
    __metadata("design:type", String)
], EquipmentDto.prototype, "nextInspectionDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['none', 'daily', 'weekly', 'monthly']),
    __metadata("design:type", String)
], EquipmentDto.prototype, "maintenanceCadence", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(datePattern),
    __metadata("design:type", String)
], EquipmentDto.prototype, "nextMaintenanceDate", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], EquipmentDto.prototype, "active", void 0);
class InspectionResultDto {
    itemIndex;
    passed;
    note;
}
exports.InspectionResultDto = InspectionResultDto;
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], InspectionResultDto.prototype, "itemIndex", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], InspectionResultDto.prototype, "passed", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(1000),
    __metadata("design:type", String)
], InspectionResultDto.prototype, "note", void 0);
class CreateInspectionDto {
    results;
    notes;
}
exports.CreateInspectionDto = CreateInspectionDto;
__decorate([
    (0, class_validator_1.IsArray)(),
    (0, class_validator_1.ArrayMinSize)(1),
    (0, class_validator_1.ArrayMaxSize)(100),
    (0, class_validator_1.ValidateNested)({ each: true }),
    (0, class_transformer_1.Type)(() => InspectionResultDto),
    __metadata("design:type", Array)
], CreateInspectionDto.prototype, "results", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(2000),
    __metadata("design:type", String)
], CreateInspectionDto.prototype, "notes", void 0);
class EquipmentMaintenanceDto {
    notes;
}
exports.EquipmentMaintenanceDto = EquipmentMaintenanceDto;
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(3, 2000),
    __metadata("design:type", String)
], EquipmentMaintenanceDto.prototype, "notes", void 0);
//# sourceMappingURL=hospital-operations.dto.js.map