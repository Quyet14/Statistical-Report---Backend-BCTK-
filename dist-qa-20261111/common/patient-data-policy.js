"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assertOperationalText = assertOperationalText;
const common_1 = require("@nestjs/common");
const patientDataLabels = /\b(patient(?:\s+name|\s+id)?|medical\s+record|mrn|national\s+id|insurance\s+number|benh\s+nhan|nguoi\s+benh|benh\s+an|ma\s+bn|bao\s+hiem\s+y\s+te|cccd|cmnd|ngay\s+sinh)\b/i;
function assertOperationalText(...values) {
    const text = values.filter(Boolean).join(' ');
    const normalized = text
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .replace(/đ/g, 'd')
        .replace(/Đ/g, 'D');
    if (patientDataLabels.test(normalized))
        throw new common_1.BadRequestException('Không nhập thông tin nhận diện người bệnh vào checklist hoặc nội dung vận hành');
}
//# sourceMappingURL=patient-data-policy.js.map