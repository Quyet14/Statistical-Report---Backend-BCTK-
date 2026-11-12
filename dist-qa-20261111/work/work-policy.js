"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.workScope = workScope;
exports.vietnamDay = vietnamDay;
exports.validDay = validDay;
exports.nextOccurrence = nextOccurrence;
exports.reviewAction = reviewAction;
exports.vietnamTimestamp = vietnamTimestamp;
const work_collaboration_policy_1 = require("./work-collaboration-policy");
const common_1 = require("@nestjs/common");
function workScope(actor) {
    if (actor.role === 'viewer' && process.env.ORGANIZATION_ENABLED === 'true')
        return { sql: '1=1', values: [] };
    if (actor.role === 'leader' &&
        process.env.ORGANIZATION_ENABLED === 'true' &&
        actor.departmentId != null)
        return {
            sql: 'u.departmentId=? AND (t.assigneeId=? OR EXISTS(SELECT 1 FROM organization_members om JOIN organization_teams og ON og.id=om.teamId WHERE om.userId=t.assigneeId AND og.leaderId=? AND og.departmentId=u.departmentId AND og.active=true))',
            values: [actor.departmentId, actor.id, actor.id],
        };
    if (actor.role === 'admin')
        return { sql: '1=1', values: [] };
    if (actor.role === 'manager' && actor.departmentId != null)
        return { sql: 'u.departmentId=?', values: [actor.departmentId] };
    if (actor.role === 'staff')
        return (0, work_collaboration_policy_1.collaborationEnabled)()
            ? {
                sql: '(t.assigneeId=? OR EXISTS(SELECT 1 FROM task_participants tp JOIN users member ON member.id=tp.userId WHERE tp.taskId=t.id AND tp.userId=? AND member.isActive=true AND member.departmentId=u.departmentId))',
                values: [actor.id, actor.id],
            }
            : { sql: 't.assigneeId=?', values: [actor.id] };
    return { sql: '1=0', values: [] };
}
function vietnamDay(date = new Date()) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
    })
        .formatToParts(date)
        .map((x) => [x.type, x.value]));
    return p.year + '-' + p.month + '-' + p.day;
}
function validDay(value) {
    if (typeof value !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
        !Number.isFinite(Date.parse(value + 'T00:00:00Z')) ||
        new Date(value + 'T00:00:00Z').toISOString().slice(0, 10) !== value)
        throw new common_1.BadRequestException('Ngày không hợp lệ');
    return value;
}
function nextOccurrence(day, cadence, anchor) {
    const date = new Date(validDay(day) + 'T00:00:00Z');
    if (cadence === 'daily')
        date.setUTCDate(date.getUTCDate() + 1);
    else if (cadence === 'weekly')
        date.setUTCDate(date.getUTCDate() + 7);
    else if (cadence === 'monthly') {
        const wanted = Number(anchor.slice(8));
        date.setUTCDate(1);
        date.setUTCMonth(date.getUTCMonth() + 1);
        const last = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + 1, 0)).getUTCDate();
        date.setUTCDate(Math.min(wanted, last));
    }
    else
        throw new common_1.BadRequestException('Chu kỳ không hợp lệ');
    return date.toISOString().slice(0, 10);
}
function reviewAction(task, actor, action, reason) {
    if (action === 'submit') {
        if (task.assigneeId !== actor.id)
            throw new common_1.ForbiddenException('Chỉ người thực hiện được gửi duyệt');
        if (!task.reviewerId)
            throw new common_1.BadRequestException('Chưa chọn người duyệt');
        if (task.approvalState === 'approved' || task.approvalState === 'submitted')
            throw new common_1.BadRequestException('Công việc đang khóa');
    }
    else if (action === 'approve' || action === 'reject') {
        if (task.reviewerId !== actor.id || task.assigneeId === actor.id)
            throw new common_1.ForbiddenException('Bạn không phải người duyệt hoặc đang tự duyệt');
        if (task.approvalState !== 'submitted')
            throw new common_1.BadRequestException('Công việc chưa chờ duyệt');
        if (action === 'reject' && (!reason || reason.trim().length < 3))
            throw new common_1.BadRequestException('Cần nhập lý do từ chối ít nhất 3 ký tự');
    }
    else if (action === 'reopen') {
        if (actor.role !== 'admin' && task.reviewerId !== actor.id)
            throw new common_1.ForbiddenException('Chỉ quản trị viên hoặc người duyệt được mở khóa');
    }
    else
        throw new common_1.BadRequestException('Thao tác không hợp lệ');
}
function vietnamTimestamp(date = new Date()) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-CA', {
        timeZone: 'Asia/Ho_Chi_Minh',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
    })
        .formatToParts(date)
        .map((x) => [x.type, x.value]));
    return (p.year +
        '-' +
        p.month +
        '-' +
        p.day +
        ' ' +
        p.hour +
        ':' +
        p.minute +
        ':' +
        p.second);
}
//# sourceMappingURL=work-policy.js.map