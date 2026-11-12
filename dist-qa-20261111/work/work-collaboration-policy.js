"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.collaborationEnabled = void 0;
exports.isContributor = isContributor;
exports.assertIndependentReviewer = assertIndependentReviewer;
exports.workflowNotice = workflowNotice;
exports.prepareSubmission = prepareSubmission;
exports.advanceApproval = advanceApproval;
exports.assertTypedFieldsComplete = assertTypedFieldsComplete;
exports.applyFieldValue = applyFieldValue;
const node_crypto_1 = require("node:crypto");
const common_1 = require("@nestjs/common");
const task_dependencies_1 = require("./task-dependencies");
const collaborationEnabled = () => (0, task_dependencies_1.dependenciesEnabled)() &&
    process.env.WORK_COLLABORATION_ENABLED === 'true' &&
    process.env.WORK_COORDINATION_ENABLED === 'true' &&
    process.env.ORGANIZATION_ENABLED === 'true';
exports.collaborationEnabled = collaborationEnabled;
async function isContributor(db, taskId, userId) {
    if (!(0, exports.collaborationEnabled)())
        return false;
    const rows = await db.query('SELECT p.userId FROM task_participants p JOIN tasks t ON t.id=p.taskId JOIN users owner ON owner.id=t.assigneeId JOIN users member ON member.id=p.userId WHERE p.taskId=? AND p.userId=? AND member.isActive=true AND member.departmentId=owner.departmentId', [taskId, userId]);
    return rows.length > 0;
}
async function assertIndependentReviewer(db, taskId, userId) {
    if (userId && (await isContributor(db, taskId, userId)))
        throw new common_1.ForbiddenException('Người phối hợp không được tự duyệt công việc');
}
async function workflowNotice(db, taskId, userId, type, title, message, href, eventKey) {
    if (!(0, exports.collaborationEnabled)())
        return;
    const preference = type === 'approval' ? 'approvals' : 'handoffs';
    await db.query('INSERT IGNORE INTO notifications(taskId,userId,title,message,type,notificationDate,eventKey,href) SELECT ?,?,?,?,?,DATE(NOW()),?,? WHERE EXISTS(SELECT 1 FROM users WHERE id=? AND isActive=true) AND COALESCE((SELECT ' +
        preference +
        ' FROM notification_preferences WHERE userId=?),true)=true', [
        taskId,
        userId,
        title,
        message,
        type,
        eventKey || type + ':' + (0, node_crypto_1.randomUUID)(),
        href,
        userId,
        userId,
    ]);
}
async function prepareSubmission(db, taskId) {
    if (!(0, exports.collaborationEnabled)())
        return;
    const rows = await db.query('SELECT reviewerId FROM task_approval_steps WHERE taskId=? ORDER BY position', [taskId]);
    if (rows.length) {
        await db.query("UPDATE task_approval_steps SET state='pending',actedById=NULL,actedAt=NULL,reason=NULL WHERE taskId=?", [taskId]);
        await db.query('UPDATE task_operations SET reviewerId=? WHERE taskId=?', [
            rows[0].reviewerId,
            taskId,
        ]);
    }
    const [task] = await db.query('SELECT t.title,m.reviewerId FROM tasks t JOIN task_operations m ON m.taskId=t.id WHERE t.id=?', [taskId]);
    if (task?.reviewerId)
        await workflowNotice(db, taskId, task.reviewerId, 'approval', 'Có công việc chờ bạn duyệt', task.title, '/workflow/tasks/' + taskId);
}
async function advanceApproval(db, task, actorId, action, reason) {
    if (!(0, exports.collaborationEnabled)())
        return false;
    const rows = await db.query('SELECT * FROM task_approval_steps WHERE taskId=? ORDER BY position', [task.id]);
    if (action === 'reopen') {
        if (rows.length) {
            await db.query("UPDATE task_approval_steps SET state='pending',actedById=NULL,actedAt=NULL,reason=NULL WHERE taskId=?", [task.id]);
            await db.query('UPDATE task_operations SET reviewerId=? WHERE taskId=?', [
                rows[0].reviewerId,
                task.id,
            ]);
        }
        return false;
    }
    if (!['approve', 'reject'].includes(action))
        return false;
    if (rows.length) {
        const step = rows.find((row) => row.state === 'pending');
        if (!step || step.reviewerId !== task.reviewerId)
            throw new common_1.BadRequestException('Luồng phê duyệt đã thay đổi; tải lại công việc');
        if (action === 'approve' &&
            rows.some((row) => row.position !== step.position &&
                (row.reviewerId === actorId ||
                    (row.state === 'approved' && row.actedById === actorId))))
            throw new common_1.ForbiddenException('Một người không được duyệt thay cho nhiều cấp của cùng công việc');
        await db.query('UPDATE task_approval_steps SET state=?,actedById=?,actedAt=NOW(),reason=? WHERE taskId=? AND position=?', [
            action === 'approve' ? 'approved' : 'rejected',
            actorId,
            reason || null,
            task.id,
            step.position,
        ]);
        const next = rows.find((row) => row.position > step.position);
        if (action === 'approve' && next) {
            const [reviewer] = await db.query('SELECT role,isActive,departmentId FROM users WHERE id=?', [next.reviewerId]);
            if (!reviewer?.isActive ||
                !['admin', 'manager', 'leader'].includes(reviewer.role) ||
                next.reviewerId === task.assigneeId ||
                (reviewer.role !== 'admin' &&
                    reviewer.departmentId !== task.departmentId))
                throw new common_1.BadRequestException('Người duyệt cấp tiếp theo không còn hợp lệ; cần quản trị viên cập nhật quy trình');
            if (reviewer.role === 'leader') {
                const teams = await db.query('SELECT team.id FROM organization_teams team JOIN organization_members member ON member.teamId=team.id WHERE team.leaderId=? AND team.active=true AND team.departmentId=? AND member.userId=?', [next.reviewerId, task.departmentId, task.assigneeId]);
                if (!teams.length)
                    throw new common_1.BadRequestException('Người duyệt cấp tiếp theo không còn quản lý nhóm thực hiện');
            }
            await db.query("UPDATE task_operations SET reviewerId=?,approvalState='submitted',reviewedAt=NOW(),completedAt=NULL WHERE taskId=?", [next.reviewerId, task.id]);
            await workflowNotice(db, task.id, next.reviewerId, 'approval', 'Công việc chuyển đến cấp duyệt của bạn', task.title, '/workflow/tasks/' + task.id);
            return true;
        }
    }
    await workflowNotice(db, task.id, task.assigneeId, 'approval', action === 'approve' ? 'Công việc đã được duyệt' : 'Công việc cần bổ sung', task.title, '/workflow/tasks/' + task.id);
    return false;
}
async function assertTypedFieldsComplete(db, taskId) {
    if (!(0, exports.collaborationEnabled)())
        return;
    const rows = await db.query(`SELECT id FROM task_checklist_items WHERE taskId=? AND fieldType IN ('number','signature') AND (
    completed=false OR (fieldType='number' AND (numberValue IS NULL OR (lowerBound IS NOT NULL AND numberValue<lowerBound) OR (upperBound IS NOT NULL AND numberValue>upperBound)))
    OR (fieldType='signature' AND (signedById IS NULL OR signedAt IS NULL))) LIMIT 1`, [taskId]);
    if (rows.length)
        throw new common_1.BadRequestException('Cần hoàn tất giá trị số và ký xác nhận trước khi hoàn thành hoặc gửi duyệt');
}
async function applyFieldValue(db, item, dto, actorId, actorRole) {
    if (!(0, exports.collaborationEnabled)())
        return;
    if (dto.title !== undefined &&
        item.completed &&
        ['number', 'signature'].includes(item.fieldType) &&
        String(dto.title).trim() !== item.title)
        throw new common_1.BadRequestException('Mở lại mục trước khi thay đổi nội dung đã xác nhận');
    if (item.fieldType === 'signature' &&
        item.completed &&
        item.signedById !== actorId &&
        actorRole !== 'admin' &&
        (dto.completed === false || dto.sign === true))
        throw new common_1.ForbiddenException('Chỉ người ký hoặc admin được mở lại xác nhận này');
    if (dto.completed === false) {
        await db.query('UPDATE task_checklist_items SET numberValue=NULL,signedById=NULL,signedAt=NULL WHERE id=?', [item.id]);
        return;
    }
    if (dto.completed !== true)
        return;
    if (item.outcome === 'fail')
        throw new common_1.BadRequestException('Mục không đạt cần được xử lý trước khi hoàn thành');
    if (item.fieldType === 'number') {
        const value = dto.value;
        if (typeof value !== 'number' ||
            !Number.isFinite(value) ||
            Math.abs(value) > 1000000000 ||
            (item.lowerBound !== null && value < Number(item.lowerBound)) ||
            (item.upperBound !== null && value > Number(item.upperBound)))
            throw new common_1.BadRequestException('Giá trị số không hợp lệ hoặc ngoài khoảng yêu cầu');
        await db.query('UPDATE task_checklist_items SET numberValue=? WHERE id=?', [
            value,
            item.id,
        ]);
    }
    if (item.fieldType === 'signature') {
        if (dto.sign !== true)
            throw new common_1.BadRequestException('Cần chủ động xác nhận ký bằng tài khoản đang đăng nhập');
        await db.query('UPDATE task_checklist_items SET signedById=?,signedAt=NOW() WHERE id=?', [actorId, item.id]);
    }
}
//# sourceMappingURL=work-collaboration-policy.js.map