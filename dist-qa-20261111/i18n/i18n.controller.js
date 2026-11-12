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
exports.I18nController = void 0;
const common_1 = require("@nestjs/common");
const jwt_auth_guard_1 = require("../common/guards/jwt-auth.guard");
const i18n_service_1 = require("./i18n.service");
let I18nController = class I18nController {
    i18n;
    constructor(i18n) {
        this.i18n = i18n;
    }
    async dictionary(locale, offset, limit) {
        if (locale !== 'vi' && locale !== 'en') {
            throw new common_1.BadRequestException('Ngôn ngữ không hợp lệ');
        }
        const paged = offset !== undefined || limit !== undefined;
        const parsedOffset = offset === undefined ? 0 : Number(offset);
        const parsedLimit = paged
            ? limit === undefined
                ? 40
                : Number(limit)
            : this.i18n.catalogSize;
        if (!Number.isSafeInteger(parsedOffset) ||
            parsedOffset < 0 ||
            !Number.isSafeInteger(parsedLimit) ||
            parsedLimit < 1 ||
            (paged && parsedLimit > 80))
            throw new common_1.BadRequestException('Phân trang bản dịch không hợp lệ');
        const translations = await this.i18n.dictionary(locale, parsedOffset, parsedLimit);
        return paged
            ? {
                translations,
                offset: parsedOffset,
                total: this.i18n.catalogSize,
            }
            : translations;
    }
};
exports.I18nController = I18nController;
__decorate([
    (0, common_1.Get)(':locale'),
    __param(0, (0, common_1.Param)('locale')),
    __param(1, (0, common_1.Query)('offset')),
    __param(2, (0, common_1.Query)('limit')),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [String, String, String]),
    __metadata("design:returntype", Promise)
], I18nController.prototype, "dictionary", null);
exports.I18nController = I18nController = __decorate([
    (0, common_1.Controller)('i18n'),
    (0, common_1.UseGuards)(jwt_auth_guard_1.JwtAuthGuard),
    __metadata("design:paramtypes", [i18n_service_1.I18nService])
], I18nController);
//# sourceMappingURL=i18n.controller.js.map