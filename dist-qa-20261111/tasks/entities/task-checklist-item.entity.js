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
exports.TaskChecklistItemEntity = void 0;
const typeorm_1 = require("typeorm");
let TaskChecklistItemEntity = class TaskChecklistItemEntity {
    id;
    taskId;
    title;
    completed;
    outcome;
    completedAt;
    sortOrder;
    createdAt;
};
exports.TaskChecklistItemEntity = TaskChecklistItemEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], TaskChecklistItemEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int' }),
    __metadata("design:type", Number)
], TaskChecklistItemEntity.prototype, "taskId", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 255 }),
    __metadata("design:type", String)
], TaskChecklistItemEntity.prototype, "title", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'boolean', default: false }),
    __metadata("design:type", Boolean)
], TaskChecklistItemEntity.prototype, "completed", void 0);
__decorate([
    (0, typeorm_1.Column)({
        type: 'enum',
        enum: ['pending', 'pass', 'fail', 'na'],
        default: 'pending',
    }),
    __metadata("design:type", String)
], TaskChecklistItemEntity.prototype, "outcome", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime', nullable: true }),
    __metadata("design:type", Date)
], TaskChecklistItemEntity.prototype, "completedAt", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'int', default: 0 }),
    __metadata("design:type", Number)
], TaskChecklistItemEntity.prototype, "sortOrder", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ type: 'datetime' }),
    __metadata("design:type", Date)
], TaskChecklistItemEntity.prototype, "createdAt", void 0);
exports.TaskChecklistItemEntity = TaskChecklistItemEntity = __decorate([
    (0, typeorm_1.Entity)('task_checklist_items')
], TaskChecklistItemEntity);
//# sourceMappingURL=task-checklist-item.entity.js.map