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
exports.DeviceLogoutDto = exports.DeviceDto = void 0;
const class_validator_1 = require("class-validator");
class DeviceDto {
    deviceToken;
    userAgent;
}
exports.DeviceDto = DeviceDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[a-f0-9-]{36}\.[a-f0-9]{64}$/),
    __metadata("design:type", String)
], DeviceDto.prototype, "deviceToken", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(512),
    __metadata("design:type", String)
], DeviceDto.prototype, "userAgent", void 0);
class DeviceLogoutDto extends DeviceDto {
    refreshToken;
}
exports.DeviceLogoutDto = DeviceLogoutDto;
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Matches)(/^[a-f0-9-]{36}\.[a-f0-9]{64}$/),
    __metadata("design:type", String)
], DeviceLogoutDto.prototype, "refreshToken", void 0);
//# sourceMappingURL=device.dto.js.map