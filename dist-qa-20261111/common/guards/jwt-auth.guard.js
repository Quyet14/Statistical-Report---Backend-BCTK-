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
Object.defineProperty(exports, "__esModule", { value: true });
exports.JwtAuthGuard = void 0;
const common_1 = require("@nestjs/common");
const jwt = __importStar(require("jsonwebtoken"));
const typeorm_1 = require("typeorm");
const user_entity_1 = require("../../users/entities/user.entity");
const security_config_1 = require("../security-config");
const refresh_sessions_1 = require("../refresh-sessions");
const trusted_devices_1 = require("../trusted-devices");
let JwtAuthGuard = class JwtAuthGuard {
    dataSource;
    constructor(dataSource) {
        this.dataSource = dataSource;
    }
    async canActivate(context) {
        const req = context.switchToHttp().getRequest();
        const authorization = req.headers.authorization;
        if (typeof authorization !== 'string' ||
            !/^Bearer\s+/i.test(authorization)) {
            throw new common_1.UnauthorizedException('Cần đăng nhập');
        }
        let payload;
        try {
            const verified = jwt.verify(authorization.replace(/^Bearer\s+/i, ''), (0, security_config_1.jwtSecret)(), { algorithms: ['HS256'] });
            if (typeof verified === 'string' ||
                verified.type !== 'access' ||
                typeof verified.exp !== 'number' ||
                !Number.isInteger(Number(verified.sub)) ||
                Number(verified.sub) <= 0) {
                throw new Error('Invalid access token');
            }
            payload = verified;
        }
        catch {
            throw new common_1.UnauthorizedException('Token không hợp lệ hoặc đã hết hạn');
        }
        const user = await this.dataSource
            .getRepository(user_entity_1.UserEntity)
            .findOneBy({ id: Number(payload.sub) });
        if (!user ||
            !user.isActive ||
            payload.tokenVersion !== (user.tokenVersion ?? 0))
            throw new common_1.UnauthorizedException('Tài khoản không còn hoạt động');
        if (user.mustChangePassword)
            throw new common_1.UnauthorizedException('Cần đổi mật khẩu trước khi sử dụng');
        if (payload.sid !== undefined) {
            if (typeof payload.sid !== 'string')
                throw new common_1.UnauthorizedException('Invalid session');
            const session = await new refresh_sessions_1.RefreshSessions().get(payload.sid);
            if (!session ||
                session.userId !== user.id ||
                session.version !== (user.tokenVersion ?? 0))
                throw new common_1.UnauthorizedException('Phiên đăng nhập đã hết hạn');
            if (session.deviceId) {
                const device = await new trusted_devices_1.TrustedDevices().get(session.deviceId);
                if (!device ||
                    device.userId !== user.id ||
                    device.version !== (user.tokenVersion ?? 0))
                    throw new common_1.UnauthorizedException('Thiết bị không còn được ghi nhớ');
            }
        }
        req.user = {
            ...(typeof payload.sid === 'string' ? { sessionId: payload.sid } : {}),
            id: user.id,
            sub: user.id,
            name: user.name,
            email: user.email,
            role: user.role,
            departmentId: user.departmentId ?? null,
        };
        return true;
    }
};
exports.JwtAuthGuard = JwtAuthGuard;
exports.JwtAuthGuard = JwtAuthGuard = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeorm_1.DataSource])
], JwtAuthGuard);
//# sourceMappingURL=jwt-auth.guard.js.map