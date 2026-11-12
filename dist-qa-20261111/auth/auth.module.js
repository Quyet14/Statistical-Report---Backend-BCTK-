"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AuthModule = void 0;
const account_sessions_controller_1 = require("./account-sessions.controller");
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const users_module_1 = require("../users/users.module");
const auth_controller_1 = require("./auth.controller");
const auth_service_1 = require("./auth.service");
const refresh_sessions_1 = require("../common/refresh-sessions");
const trusted_devices_1 = require("../common/trusted-devices");
const email_service_1 = require("./email.service");
const otp_token_entity_1 = require("./entities/otp-token.entity");
let AuthModule = class AuthModule {
};
exports.AuthModule = AuthModule;
exports.AuthModule = AuthModule = __decorate([
    (0, common_1.Module)({
        imports: [users_module_1.UsersModule, typeorm_1.TypeOrmModule.forFeature([otp_token_entity_1.OtpTokenEntity])],
        controllers: [auth_controller_1.AuthController, account_sessions_controller_1.AccountSessionsController],
        providers: [
            auth_service_1.AuthService,
            refresh_sessions_1.RefreshSessions,
            trusted_devices_1.TrustedDevices,
            email_service_1.EmailService,
            {
                provide: 'OTP_TOKEN_REPOSITORY',
                useFactory: (dataSource) => dataSource.getRepository(otp_token_entity_1.OtpTokenEntity),
                inject: [typeorm_2.DataSource],
            },
        ],
        exports: [auth_service_1.AuthService],
    })
], AuthModule);
//# sourceMappingURL=auth.module.js.map