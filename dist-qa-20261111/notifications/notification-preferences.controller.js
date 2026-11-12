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
exports.NotificationPreferencesController = void 0;
const common_1 = require("@nestjs/common");
const class_validator_1 = require("class-validator");
const typeorm_1 = require("typeorm");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const work_collaboration_policy_1 = require("../work/work-collaboration-policy");
class PreferencesDto {
    upcoming;
    overdue;
    mentions;
    handoffs;
    approvals;
}
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], PreferencesDto.prototype, "upcoming", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], PreferencesDto.prototype, "overdue", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], PreferencesDto.prototype, "mentions", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], PreferencesDto.prototype, "handoffs", void 0);
__decorate([
    (0, class_validator_1.IsBoolean)(),
    __metadata("design:type", Boolean)
], PreferencesDto.prototype, "approvals", void 0);
let NotificationPreferencesController = class NotificationPreferencesController {
    db;
    constructor(db) {
        this.db = db;
    }
    capabilities() {
        return { enabled: (0, work_collaboration_policy_1.collaborationEnabled)() };
    }
    async get(req) {
        if (!(0, work_collaboration_policy_1.collaborationEnabled)())
            throw new common_1.ServiceUnavailableException('Cấu hình thông báo chưa được bật');
        const [row] = await this.db.query('SELECT upcoming,overdue,mentions,handoffs,approvals FROM notification_preferences WHERE userId=?', [req.user.id]);
        return Object.fromEntries(['upcoming', 'overdue', 'mentions', 'handoffs', 'approvals'].map((key) => [key, row ? !!row[key] : true]));
    }
    async save(req, dto) {
        if (!(0, work_collaboration_policy_1.collaborationEnabled)())
            throw new common_1.ServiceUnavailableException('Cấu hình thông báo chưa được bật');
        await this.db.query('INSERT INTO notification_preferences(userId,upcoming,overdue,mentions,handoffs,approvals) VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE upcoming=VALUES(upcoming),overdue=VALUES(overdue),mentions=VALUES(mentions),handoffs=VALUES(handoffs),approvals=VALUES(approvals)', [
            req.user.id,
            dto.upcoming,
            dto.overdue,
            dto.mentions,
            dto.handoffs,
            dto.approvals,
        ]);
        return this.get(req);
    }
};
exports.NotificationPreferencesController = NotificationPreferencesController;
__decorate([
    (0, common_1.Get)('capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], NotificationPreferencesController.prototype, "capabilities", null);
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], NotificationPreferencesController.prototype, "get", null);
__decorate([
    (0, common_1.Put)(),
    __param(0, (0, common_1.Req)()),
    __param(1, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, PreferencesDto]),
    __metadata("design:returntype", Promise)
], NotificationPreferencesController.prototype, "save", null);
exports.NotificationPreferencesController = NotificationPreferencesController = __decorate([
    (0, common_1.Controller)('notifications/preferences'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    __metadata("design:paramtypes", [typeorm_1.DataSource])
], NotificationPreferencesController);
//# sourceMappingURL=notification-preferences.controller.js.map