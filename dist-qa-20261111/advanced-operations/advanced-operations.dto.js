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
exports.SubmitSurveyResponseDto = exports.SaveAdvancedRecordDto = exports.ADVANCED_KINDS = void 0;
const class_validator_1 = require("class-validator");
exports.ADVANCED_KINDS = [
    'sop',
    'shift',
    'training',
    'inspection',
    'okr',
    'automation',
    'survey',
];
class SaveAdvancedRecordDto {
    kind;
    departmentId;
    ownerId;
    title;
    titleEn;
    description;
    descriptionEn;
    payload;
    status;
}
exports.SaveAdvancedRecordDto = SaveAdvancedRecordDto;
__decorate([
    (0, class_validator_1.IsIn)(exports.ADVANCED_KINDS),
    __metadata("design:type", String)
], SaveAdvancedRecordDto.prototype, "kind", void 0);
__decorate([
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], SaveAdvancedRecordDto.prototype, "departmentId", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsInt)(),
    (0, class_validator_1.Min)(1),
    __metadata("design:type", Number)
], SaveAdvancedRecordDto.prototype, "ownerId", void 0);
__decorate([
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.Length)(1, 200),
    __metadata("design:type", String)
], SaveAdvancedRecordDto.prototype, "title", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(200),
    __metadata("design:type", String)
], SaveAdvancedRecordDto.prototype, "titleEn", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(4000),
    __metadata("design:type", String)
], SaveAdvancedRecordDto.prototype, "description", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsString)(),
    (0, class_validator_1.MaxLength)(4000),
    __metadata("design:type", String)
], SaveAdvancedRecordDto.prototype, "descriptionEn", void 0);
__decorate([
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], SaveAdvancedRecordDto.prototype, "payload", void 0);
__decorate([
    (0, class_validator_1.IsOptional)(),
    (0, class_validator_1.IsIn)(['draft', 'published', 'paused', 'completed', 'closed']),
    __metadata("design:type", String)
], SaveAdvancedRecordDto.prototype, "status", void 0);
class SubmitSurveyResponseDto {
    answers;
}
exports.SubmitSurveyResponseDto = SubmitSurveyResponseDto;
__decorate([
    (0, class_validator_1.IsObject)(),
    __metadata("design:type", Object)
], SubmitSurveyResponseDto.prototype, "answers", void 0);
//# sourceMappingURL=advanced-operations.dto.js.map