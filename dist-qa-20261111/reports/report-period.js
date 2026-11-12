"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.periodBounds = periodBounds;
exports.previousPeriod = previousPeriod;
const common_1 = require("@nestjs/common");
const work_policy_1 = require("../work/work-policy");
function periodBounds(period, date = (0, work_policy_1.vietnamDay)()) {
    if (!['day', 'week', 'month', 'quarter', 'year'].includes(period))
        throw new common_1.BadRequestException('Kỳ báo cáo không hợp lệ');
    (0, work_policy_1.validDay)(date);
    const base = new Date(date + 'T00:00:00Z');
    const start = new Date(base), end = new Date(base);
    if (period === 'week') {
        start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
        end.setTime(start.getTime());
        end.setUTCDate(end.getUTCDate() + 6);
    }
    if (period === 'month') {
        start.setUTCDate(1);
        end.setUTCMonth(end.getUTCMonth() + 1, 0);
    }
    if (period === 'quarter') {
        const month = Math.floor(base.getUTCMonth() / 3) * 3;
        start.setUTCDate(1);
        start.setUTCMonth(month);
        end.setUTCDate(1);
        end.setUTCMonth(month + 3);
        end.setUTCDate(0);
    }
    if (period === 'year') {
        start.setUTCMonth(0, 1);
        end.setUTCMonth(11, 31);
    }
    return {
        start: start.toISOString().slice(0, 10),
        end: end.toISOString().slice(0, 10),
    };
}
function previousPeriod(period, date) {
    const bounds = periodBounds(period, date);
    const day = new Date(bounds.start + 'T00:00:00Z');
    day.setUTCDate(day.getUTCDate() - 1);
    return periodBounds(period, day.toISOString().slice(0, 10));
}
//# sourceMappingURL=report-period.js.map