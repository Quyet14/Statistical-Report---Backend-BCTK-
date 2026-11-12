"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthService = void 0;
const common_1 = require("@nestjs/common");
const bcrypt = __importStar(require("bcrypt"));
const jwt = __importStar(require("jsonwebtoken"));
const typeorm_1 = require("typeorm");
const node_crypto_1 = require("node:crypto");
const security_config_1 = require("../common/security-config");
const users_service_1 = require("../users/users.service");
const refresh_sessions_1 = require("../common/refresh-sessions");
const trusted_devices_1 = require("../common/trusted-devices");
const email_service_1 = require("./email.service");
let AuthService = class AuthService {
    usersService;
    emailService;
    otpRepository;
    sessions;
    devices;
    constructor(usersService, emailService, otpRepository, sessions = new refresh_sessions_1.RefreshSessions(), devices = new trusted_devices_1.TrustedDevices()) {
        this.usersService = usersService;
        this.emailService = emailService;
        this.otpRepository = otpRepository;
        this.sessions = sessions;
        this.devices = devices;
    }
    generateOtp() {
        return String((0, node_crypto_1.randomInt)(100000, 1000000));
    }
    hashOtp(email, otp, purpose, tokenVersion) {
        return (0, node_crypto_1.createHmac)('sha256', (0, security_config_1.jwtSecret)())
            .update(JSON.stringify([email.toLowerCase(), purpose, otp, tokenVersion]))
            .digest('hex');
    }
    async setOtp(email, otp, purpose, tokenVersion) {
        const normalizedEmail = email.toLowerCase();
        otp = this.hashOtp(normalizedEmail, otp, purpose, tokenVersion);
        const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
        const record = await this.otpRepository.findOne({
            where: { email: normalizedEmail, purpose },
        });
        if (record) {
            record.otp = otp;
            record.expiresAt = expiresAt;
            await this.otpRepository.save(record);
            return;
        }
        await this.otpRepository.save({
            email: normalizedEmail,
            otp,
            purpose,
            expiresAt,
        });
    }
    async consumeOtp(email, otp, purpose, tokenVersion) {
        const result = await this.otpRepository.delete({
            email: email.toLowerCase(),
            purpose,
            otp: this.hashOtp(email, otp, purpose, tokenVersion),
            expiresAt: (0, typeorm_1.MoreThan)(new Date()),
        });
        return result.affected === 1;
    }
    async login(loginDto) {
        const user = await this.usersService.findByEmail(loginDto.email);
        if (!user || !user.isActive) {
            throw new common_1.UnauthorizedException('Invalid email or password');
        }
        if (!user.password ||
            !(await bcrypt.compare(loginDto.password, user.password))) {
            throw new common_1.UnauthorizedException('Invalid email or password');
        }
        if (user.mustChangePassword) {
            const otp = this.generateOtp();
            await this.setOtp(user.email, otp, 'login', user.tokenVersion ?? 0);
            await this.emailService.sendOtpEmail(user.email, otp);
            return {
                message: 'Tài khoản cần đổi mật khẩu. Mã OTP đã được gửi về email để xác minh.',
                email: user.email,
                requiresPasswordChange: true,
            };
        }
        const proof = await this.devices.inspect(loginDto.deviceToken, loginDto.userAgent ?? '');
        if (proof &&
            proof.record.userId === user.id &&
            proof.record.version === (user.tokenVersion ?? 0)) {
            if (loginDto.rememberDevice === false) {
                await this.devices.change(loginDto.deviceToken, loginDto.userAgent ?? '', 'forget');
                const session = await this.sessions.create(user);
                return this.sessionResponse(user, session.sid, session.refreshToken, session.record.created);
            }
            const device = await this.devices.change(loginDto.deviceToken, loginDto.userAgent ?? '', 'login', loginDto.rememberDevice === true);
            if (device) {
                const session = await this.sessions.create(user, device.id);
                return {
                    ...this.sessionResponse(user, session.sid, session.refreshToken, session.record.created),
                    deviceToken: device.token,
                    deviceExpiresAt: device.record.expires,
                };
            }
        }
        const otp = this.generateOtp();
        await this.setOtp(user.email, otp, 'login', user.tokenVersion ?? 0);
        await this.emailService.sendOtpEmail(user.email, otp);
        return {
            message: 'Mã OTP đã được gửi về email. Vui lòng nhập mã để xác minh đăng nhập.',
            email: user.email,
        };
    }
    async verifyLoginOtp(dto) {
        const user = await this.usersService.findByEmail(dto.email);
        if (!user || !user.isActive) {
            throw new common_1.UnauthorizedException('Email không tồn tại');
        }
        if (!(await this.consumeOtp(dto.email, dto.otp, 'login', user.tokenVersion ?? 0))) {
            throw new common_1.UnauthorizedException('OTP không đúng hoặc đã hết hạn');
        }
        if (user.mustChangePassword) {
            const passwordChangeToken = jwt.sign({
                sub: user.id,
                type: 'password-change',
                tokenVersion: user.tokenVersion ?? 0,
                exp: Math.floor(Date.now() / 1000) + 300,
            }, (0, security_config_1.jwtSecret)(), { algorithm: 'HS256' });
            return { passwordChangeRequired: true, passwordChangeToken };
        }
        if (dto.deviceToken)
            await this.devices.change(dto.deviceToken, dto.userAgent ?? '', 'forget');
        const device = dto.rememberDevice === true
            ? await this.devices.create(user, dto.userAgent ?? '')
            : null;
        const session = await this.sessions.create(user, device?.id);
        return {
            ...this.sessionResponse(user, session.sid, session.refreshToken, session.record.created),
            ...(device
                ? { deviceToken: device.token, deviceExpiresAt: device.record.expires }
                : {}),
        };
    }
    sessionResponse(user, sid, refreshToken, created) {
        const now = Math.floor(Date.now() / 1000);
        const absolute = Math.floor((created + refresh_sessions_1.SESSION_MAX_MS) / 1000);
        const accessToken = jwt.sign({
            sub: user.id,
            type: 'access',
            sid,
            tokenVersion: user.tokenVersion ?? 0,
            exp: Math.min(now + 900, absolute),
        }, (0, security_config_1.jwtSecret)(), { algorithm: 'HS256' });
        return {
            accessToken,
            refreshToken,
            sessionExpiresAt: created + refresh_sessions_1.SESSION_MAX_MS,
            user: {
                id: user.id,
                email: user.email,
                name: user.name,
                role: user.role,
                departmentId: user.departmentId ?? null,
            },
        };
    }
    async refresh(refreshToken) {
        const { sid, record } = await this.sessions.inspect(refreshToken);
        const user = await this.usersService.findByEmail(record.email);
        if (!user ||
            !user.isActive ||
            user.mustChangePassword ||
            user.id !== record.userId ||
            (user.tokenVersion ?? 0) !== record.version) {
            await this.sessions.revoke(sid);
            throw new common_1.UnauthorizedException('Tài khoản không còn hoạt động');
        }
        if (record.deviceId) {
            const device = await this.devices.get(record.deviceId);
            if (!device ||
                device.userId !== user.id ||
                device.version !== (user.tokenVersion ?? 0)) {
                await this.sessions.revoke(sid);
                throw new common_1.UnauthorizedException('Thiết bị không còn được ghi nhớ');
            }
        }
        const next = await this.sessions.rotate(refreshToken, sid);
        return this.sessionResponse(user, sid, next, record.created);
    }
    async deviceStatus(deviceToken, userAgent = '') {
        const proof = await this.devices.inspect(deviceToken, userAgent);
        if (!proof)
            return { remembered: false, autoLogin: false };
        const user = await this.usersService.findByEmail(proof.record.email);
        if (!user ||
            !user.isActive ||
            user.mustChangePassword ||
            user.id !== proof.record.userId ||
            (user.tokenVersion ?? 0) !== proof.record.version) {
            await this.devices.revoke(proof.id);
            return { remembered: false, autoLogin: false };
        }
        return {
            remembered: true,
            autoLogin: proof.record.autoLogin,
            expiresAt: proof.record.expires,
        };
    }
    async resumeDevice(deviceToken, userAgent = '') {
        const proof = await this.devices.inspect(deviceToken, userAgent);
        if (!proof || !proof.record.autoLogin)
            throw new common_1.UnauthorizedException('Thiết bị chưa được bật tự đăng nhập');
        const user = await this.usersService.findByEmail(proof.record.email);
        if (!user ||
            !user.isActive ||
            user.mustChangePassword ||
            user.id !== proof.record.userId ||
            (user.tokenVersion ?? 0) !== proof.record.version) {
            await this.devices.revoke(proof.id);
            throw new common_1.UnauthorizedException('Thiết bị không còn được ghi nhớ');
        }
        const device = await this.devices.change(deviceToken, userAgent, 'resume');
        if (!device)
            throw new common_1.UnauthorizedException('Thiết bị không còn được ghi nhớ');
        const session = await this.sessions.create(user, device.id);
        return {
            ...this.sessionResponse(user, session.sid, session.refreshToken, session.record.created),
            deviceToken: device.token,
            deviceExpiresAt: device.record.expires,
        };
    }
    async forgetDevice(deviceToken, userAgent = '', refreshToken) {
        if (deviceToken)
            await this.devices.change(deviceToken, userAgent, 'forget');
        return this.logout(refreshToken);
    }
    async logout(refreshToken, deviceToken, userAgent = '') {
        if (deviceToken)
            await this.devices.change(deviceToken, userAgent, 'disable');
        try {
            const { sid } = await this.sessions.inspect(refreshToken ?? '');
            await this.sessions.revoke(sid);
        }
        catch (error) {
            if (!(error instanceof common_1.UnauthorizedException))
                throw error;
        }
        return { message: 'Đã đăng xuất' };
    }
    async forgotPassword(dto) {
        const response = {
            message: 'If the account is eligible, a password reset OTP has been sent.',
            email: dto.email,
        };
        const user = await this.usersService.findByEmail(dto.email);
        if (!user || !user.isActive)
            return response;
        const otp = this.generateOtp();
        await this.setOtp(user.email, otp, 'reset-password', user.tokenVersion ?? 0);
        await this.emailService.sendOtpEmail(user.email, otp);
        return response;
    }
    async resetPassword(dto) {
        const user = await this.usersService.findByEmail(dto.email);
        if (!user || !user.isActive) {
            throw new common_1.UnauthorizedException('Email không tồn tại');
        }
        if (!(await this.consumeOtp(dto.email, dto.otp, 'reset-password', user.tokenVersion ?? 0))) {
            throw new common_1.UnauthorizedException('OTP không đúng hoặc đã hết hạn');
        }
        await this.usersService.updatePassword(dto.email, dto.newPassword);
        return {
            message: 'đổi mật khẩu mới thành công',
            email: dto.email,
        };
    }
    async completeInitialPasswordChange(dto) {
        let payload;
        try {
            const verified = jwt.verify(dto.passwordChangeToken, (0, security_config_1.jwtSecret)(), {
                algorithms: ['HS256'],
            });
            if (typeof verified === 'string' ||
                verified.type !== 'password-change' ||
                !Number.isInteger(Number(verified.sub)) ||
                Number(verified.sub) <= 0 ||
                !Number.isInteger(Number(verified.tokenVersion)))
                throw new Error('Invalid password change token');
            payload = verified;
        }
        catch {
            throw new common_1.UnauthorizedException('Xác minh đổi mật khẩu không hợp lệ hoặc đã hết hạn');
        }
        const user = await this.usersService.findOne(Number(payload.sub));
        if (!user ||
            !user.isActive ||
            !user.mustChangePassword ||
            (user.tokenVersion ?? 0) !== Number(payload.tokenVersion))
            throw new common_1.UnauthorizedException('Tài khoản không còn yêu cầu đổi mật khẩu');
        const updated = await this.usersService.updateInitialPassword(user.id, Number(payload.tokenVersion), dto.newPassword);
        if (!updated)
            throw new common_1.UnauthorizedException('Tài khoản đã thay đổi; hãy đăng nhập lại');
        return {
            message: 'Mật khẩu đã được cập nhật. Vui lòng đăng nhập lại.',
        };
    }
};
exports.AuthService = AuthService;
exports.AuthService = AuthService = __decorate([
    (0, common_1.Injectable)(),
    __param(2, (0, common_1.Inject)('OTP_TOKEN_REPOSITORY')),
    __metadata("design:paramtypes", [users_service_1.UsersService,
        email_service_1.EmailService,
        typeorm_1.Repository,
        refresh_sessions_1.RefreshSessions,
        trusted_devices_1.TrustedDevices])
], AuthService);
//# sourceMappingURL=auth.service.js.map