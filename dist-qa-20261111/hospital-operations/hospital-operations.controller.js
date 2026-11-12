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
exports.HospitalOperationsController = void 0;
const common_1 = require("@nestjs/common");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const roles_guard_1 = require("../common/guards/roles.guard");
const hospital_operations_service_1 = require("./hospital-operations.service");
const hospital_operations_dto_1 = require("./hospital-operations.dto");
let HospitalOperationsController = class HospitalOperationsController {
    operations;
    constructor(operations) {
        this.operations = operations;
    }
    capabilities() {
        return this.operations.capabilities();
    }
    departments() {
        return this.operations.departments();
    }
    recipients(req, departmentId) {
        return this.operations.recipients(req.user, Number(departmentId));
    }
    requests(req, query) {
        return this.operations.requests(req.user, query);
    }
    createRequest(req, dto) {
        return this.operations.createRequest(req.user, dto);
    }
    updateRequest(req, id, dto) {
        return this.operations.updateRequest(req.user, id, dto);
    }
    incidents(req, query) {
        return this.operations.incidents(req.user, query);
    }
    createIncident(req, dto) {
        return this.operations.createIncident(req.user, dto);
    }
    updateIncident(req, id, dto) {
        return this.operations.updateIncident(req.user, id, dto);
    }
    equipment(req, query) {
        return this.operations.equipment(req.user, query);
    }
    createEquipment(req, dto) {
        return this.operations.saveEquipment(req.user, undefined, dto);
    }
    updateEquipment(req, id, dto) {
        return this.operations.saveEquipment(req.user, id, dto);
    }
    equipmentByQr(req, code) {
        return this.operations.equipmentByQr(req.user, code);
    }
    inspectEquipment(req, id, dto) {
        return this.operations.inspectEquipment(req.user, id, dto);
    }
    maintainEquipment(req, id, dto) {
        return this.operations.maintainEquipment(req.user, id, dto);
    }
};
exports.HospitalOperationsController = HospitalOperationsController;
__decorate([
    (0, common_1.Get)('capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], HospitalOperationsController.prototype, "capabilities", null);
__decorate([
    (0, common_1.Get)('departments'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], HospitalOperationsController.prototype, "departments", null);
__decorate([
    (0, common_1.Get)('recipients'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)('departmentId')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], HospitalOperationsController.prototype, "recipients", null);
__decorate([
    (0, common_1.Get)('requests'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], HospitalOperationsController.prototype, "requests", null);
__decorate([
    (0, common_1.Post)('requests'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, hospital_operations_dto_1.CreateDepartmentRequestDto]),
    __metadata("design:returntype", void 0)
], HospitalOperationsController.prototype, "createRequest", null);
__decorate([
    (0, common_1.Patch)('requests/:id/status'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Number, hospital_operations_dto_1.RequestStatusDto]),
    __metadata("design:returntype", void 0)
], HospitalOperationsController.prototype, "updateRequest", null);
__decorate([
    (0, common_1.Get)('incidents'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], HospitalOperationsController.prototype, "incidents", null);
__decorate([
    (0, common_1.Post)('incidents/from-checklist'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, hospital_operations_dto_1.CreateIncidentDto]),
    __metadata("design:returntype", void 0)
], HospitalOperationsController.prototype, "createIncident", null);
__decorate([
    (0, common_1.Patch)('incidents/:id/status'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Number, hospital_operations_dto_1.IncidentStatusDto]),
    __metadata("design:returntype", void 0)
], HospitalOperationsController.prototype, "updateIncident", null);
__decorate([
    (0, common_1.Get)('equipment'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Query)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], HospitalOperationsController.prototype, "equipment", null);
__decorate([
    (0, common_1.Post)('equipment'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, hospital_operations_dto_1.EquipmentDto]),
    __metadata("design:returntype", void 0)
], HospitalOperationsController.prototype, "createEquipment", null);
__decorate([
    (0, common_1.Put)('equipment/:id'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Number, hospital_operations_dto_1.EquipmentDto]),
    __metadata("design:returntype", void 0)
], HospitalOperationsController.prototype, "updateEquipment", null);
__decorate([
    (0, common_1.Get)('equipment/qr/:code'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('code')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], HospitalOperationsController.prototype, "equipmentByQr", null);
__decorate([
    (0, common_1.Post)('equipment/:id/inspections'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Number, hospital_operations_dto_1.CreateInspectionDto]),
    __metadata("design:returntype", void 0)
], HospitalOperationsController.prototype, "inspectEquipment", null);
__decorate([
    (0, common_1.Post)('equipment/:id/maintenance'),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Param)('id', common_1.ParseIntPipe)),
    __param(2, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Number, hospital_operations_dto_1.EquipmentMaintenanceDto]),
    __metadata("design:returntype", void 0)
], HospitalOperationsController.prototype, "maintainEquipment", null);
exports.HospitalOperationsController = HospitalOperationsController = __decorate([
    (0, common_1.Controller)('hospital-operations'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard, roles_guard_1.RolesGuard),
    __metadata("design:paramtypes", [hospital_operations_service_1.HospitalOperationsService])
], HospitalOperationsController);
//# sourceMappingURL=hospital-operations.controller.js.map