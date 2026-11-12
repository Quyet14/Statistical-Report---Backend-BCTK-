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
exports.AccountSessionsController = void 0;
const common_1 = require("@nestjs/common");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const refresh_sessions_1 = require("../common/refresh-sessions");
const trusted_devices_1 = require("../common/trusted-devices");
let AccountSessionsController = class AccountSessionsController {
    sessions;
    devices;
    constructor(sessions, devices) {
        this.sessions = sessions;
        this.devices = devices;
    }
    ready() {
        if (process.env.SESSION_MANAGEMENT_ENABLED !== 'true')
            throw new common_1.ServiceUnavailableException('Quản lý phiên chưa được bật');
    }
    capabilities() {
        return { enabled: process.env.SESSION_MANAGEMENT_ENABLED === 'true' };
    }
    async list(req) {
        this.ready();
        return {
            items: await this.sessions.listForUser(req.user.id, req.user.sessionId),
        };
    }
    async revoke(id, req) {
        this.ready();
        const record = await this.sessions.get(id);
        if (!record || record.userId !== req.user.id)
            throw new common_1.NotFoundException('Không tìm thấy phiên của bạn');
        if (record.deviceId)
            await this.devices.revoke(record.deviceId);
        await this.sessions.revoke(id);
        return { revoked: true, current: id === req.user.sessionId };
    }
};
exports.AccountSessionsController = AccountSessionsController;
__decorate([
    (0, common_1.Get)('capabilities'),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", []),
    __metadata("design:returntype", void 0)
], AccountSessionsController.prototype, "capabilities", null);
__decorate([
    (0, common_1.Get)(),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", Promise)
], AccountSessionsController.prototype, "list", null);
__decorate([
    (0, common_1.Post)(':id/revoke'),
    __param(0, (0, common_1.Param)('id')),
    __param(1, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, Object]),
    __metadata("design:returntype", Promise)
], AccountSessionsController.prototype, "revoke", null);
exports.AccountSessionsController = AccountSessionsController = __decorate([
    (0, common_1.Controller)('auth/sessions'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    __metadata("design:paramtypes", [refresh_sessions_1.RefreshSessions,
        trusted_devices_1.TrustedDevices])
], AccountSessionsController);
//# sourceMappingURL=account-sessions.controller.js.map