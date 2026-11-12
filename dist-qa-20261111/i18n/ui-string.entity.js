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
exports.UiStringEntity = void 0;
const typeorm_1 = require("typeorm");
let UiStringEntity = class UiStringEntity {
    id;
    stringKey;
    locale;
    text;
    sourceHash;
    reviewed;
    updatedAt;
};
exports.UiStringEntity = UiStringEntity;
__decorate([
    (0, typeorm_1.PrimaryGeneratedColumn)(),
    __metadata("design:type", Number)
], UiStringEntity.prototype, "id", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 160 }),
    __metadata("design:type", String)
], UiStringEntity.prototype, "stringKey", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'varchar', length: 12 }),
    __metadata("design:type", String)
], UiStringEntity.prototype, "locale", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'text' }),
    __metadata("design:type", String)
], UiStringEntity.prototype, "text", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'char', length: 40 }),
    __metadata("design:type", String)
], UiStringEntity.prototype, "sourceHash", void 0);
__decorate([
    (0, typeorm_1.Column)({ type: 'boolean', default: false }),
    __metadata("design:type", Boolean)
], UiStringEntity.prototype, "reviewed", void 0);
__decorate([
    (0, typeorm_1.UpdateDateColumn)({ type: 'datetime' }),
    __metadata("design:type", Date)
], UiStringEntity.prototype, "updatedAt", void 0);
exports.UiStringEntity = UiStringEntity = __decorate([
    (0, typeorm_1.Entity)({ name: 'ui_strings' }),
    (0, typeorm_1.Index)('UQ_ui_strings_key_locale', ['stringKey', 'locale'], { unique: true })
], UiStringEntity);
//# sourceMappingURL=ui-string.entity.js.map