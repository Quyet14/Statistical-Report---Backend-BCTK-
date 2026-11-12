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
exports.AuthController = void 0;
const common_1 = require("@nestjs/common");
const auth_service_1 = require("./auth.service");
const refresh_session_dto_1 = require("./dto/refresh-session.dto");
const device_dto_1 = require("./dto/device.dto");
const forgot_password_dto_1 = require("./dto/forgot-password.dto");
const login_dto_1 = require("./dto/login.dto");
const reset_password_dto_1 = require("./dto/reset-password.dto");
const verify_login_otp_dto_1 = require("./dto/verify-login-otp.dto");
const initial_password_change_dto_1 = require("./dto/initial-password-change.dto");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
let AuthController = class AuthController {
    authService;
    constructor(authService) {
        this.authService = authService;
    }
    me(req) {
        const { id, name, email, role, departmentId } = req.user;
        return { id, name, email, role, departmentId };
    }
    refresh(dto) {
        return this.authService.refresh(dto.refreshToken);
    }
    logout(dto) {
        return this.authService.logout(dto.refreshToken, dto.deviceToken, dto.userAgent);
    }
    endSession(dto) {
        return this.authService.logout(dto.refreshToken);
    }
    deviceStatus(dto) {
        return this.authService.deviceStatus(dto.deviceToken, dto.userAgent);
    }
    resumeDevice(dto) {
        return this.authService.resumeDevice(dto.deviceToken, dto.userAgent);
    }
    forgetDevice(dto) {
        return this.authService.forgetDevice(dto.deviceToken, dto.userAgent, dto.refreshToken);
    }
    login(loginDto) {
        return this.authService.login(loginDto);
    }
    verifyLoginOtp(dto) {
        return this.authService.verifyLoginOtp(dto);
    }
    forgotPassword(dto) {
        return this.authService.forgotPassword(dto);
    }
    resetPassword(dto) {
        return this.authService.resetPassword(dto);
    }
    initialPasswordChange(dto) {
        return this.authService.completeInitialPasswordChange(dto);
    }
};
exports.AuthController = AuthController;
__decorate([
    (0, common_1.Get)('me'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    __param(0, (0, common_1.Req)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "me", null);
__decorate([
    (0, common_1.Post)('refresh'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [refresh_session_dto_1.RefreshSessionDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "refresh", null);
__decorate([
    (0, common_1.Post)('logout'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [device_dto_1.DeviceLogoutDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "logout", null);
__decorate([
    (0, common_1.Post)('end-session'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [refresh_session_dto_1.RefreshSessionDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "endSession", null);
__decorate([
    (0, common_1.Post)('device-status'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [device_dto_1.DeviceDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "deviceStatus", null);
__decorate([
    (0, common_1.Post)('resume-device'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [device_dto_1.DeviceDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "resumeDevice", null);
__decorate([
    (0, common_1.Post)('forget-device'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [device_dto_1.DeviceLogoutDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "forgetDevice", null);
__decorate([
    (0, common_1.Post)('login'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [login_dto_1.LoginDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "login", null);
__decorate([
    (0, common_1.Post)('verify-login-otp'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [verify_login_otp_dto_1.VerifyLoginOtpDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "verifyLoginOtp", null);
__decorate([
    (0, common_1.Post)('forgot-password'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [forgot_password_dto_1.ForgotPasswordDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "forgotPassword", null);
__decorate([
    (0, common_1.Post)('reset-password'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [reset_password_dto_1.ResetPasswordDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "resetPassword", null);
__decorate([
    (0, common_1.Post)('initial-password-change'),
    __param(0, (0, common_1.Body)()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [initial_password_change_dto_1.InitialPasswordChangeDto]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "initialPasswordChange", null);
exports.AuthController = AuthController = __decorate([
    (0, common_1.Controller)('auth'),
    __metadata("design:paramtypes", [auth_service_1.AuthService])
], AuthController);
//# sourceMappingURL=auth.controller.js.map