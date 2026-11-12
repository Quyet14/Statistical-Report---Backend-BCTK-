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
exports.OtpTokenEntity = void 0;
const typeorm_1 = require("typeorm");
let OtpTokenEntity = class OtpTokenEntity {
    id;
    email;
    otp;
    purpose;
    expiresAt;
    createdAt;
};
exports.OtpTokenEntity = OtpTokenEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], OtpTokenEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 255 }),
    __metadata("design:type", String)
], OtpTokenEntity.prototype, "email", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 64 }),
    __metadata("design:type", String)
], OtpTokenEntity.prototype, "otp", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'enum', enum: ['login', 'reset-password'], default: 'login' }),
    __metadata("design:type", String)
], OtpTokenEntity.prototype, "purpose", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'datetime' }),
    __metadata("design:type", Date)
], OtpTokenEntity.prototype, "expiresAt", void 0);
__decorate([
    (0, typeorm_1.CreateDateColumn)({ type: 'datetime' }),
    __metadata("design:type", Date)
], OtpTokenEntity.prototype, "createdAt", void 0);
exports.OtpTokenEntity = OtpTokenEntity = __decorate([
    (0, typeorm_1.Entity)('otp_tokens'),
    (0, typeorm_1.Index)('UQ_otp_email_purpose', ['email', 'purpose'], { unique: true })
], OtpTokenEntity);
//# sourceMappingURL=otp-token.entity.js.map