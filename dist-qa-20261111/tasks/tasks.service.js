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
exports.TasksService = void 0;
const work_collaboration_policy_1 = require("../work/work-collaboration-policy");
const common_1 = require("@nestjs/common");
const work_service_1 = require("../work/work.service");
let TasksService = class TasksService {
    work;
    constructor(work) {
        this.work = work;
    }
    findAll(actor, assigneeId) {
        return this.work.list(actor, assigneeId);
    }
    findOne(id, actor) {
        return this.work.findOne(id, actor);
    }
    getMine(actor) {
        return this.work.list(actor, actor.role === 'staff' && (0, work_collaboration_policy_1.collaborationEnabled)() ? undefined : actor.id);
    }
    create(dto, actor) {
        return this.work.create(dto, actor);
    }
    update(id, dto, actor) {
        return this.work.update(id, dto, actor);
    }
    remove(id, actor) {
        return this.work.remove(id, actor);
    }
    addChecklistItem(id, actor, dto) {
        return this.work.checklist(id, undefined, dto, actor);
    }
    updateChecklistItem(id, itemId, actor, dto) {
        return this.work.checklist(id, itemId, dto, actor);
    }
};
exports.TasksService = TasksService;
exports.TasksService = TasksService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [work_service_1.WorkService])
], TasksService);
//# sourceMappingURL=tasks.service.js.map