"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.coordinationEnabled = void 0;
exports.assertNotReturned = assertNotReturned;
exports.closeTimers = closeTimers;
const common_1 = require("@nestjs/common");
const task_dependencies_1 = require("./task-dependencies");
const coordinationEnabled = () => (0, task_dependencies_1.dependenciesEnabled)() && process.env.WORK_COORDINATION_ENABLED === 'true';
exports.coordinationEnabled = coordinationEnabled;
async function assertNotReturned(db, taskId) {
    if (!(0, exports.coordinationEnabled)())
        return;
    const [row] = await db.query('SELECT returnRequestedBy FROM task_work_details WHERE taskId=?', [taskId]);
    if (row?.returnRequestedBy)
        throw new common_1.ConflictException('Công việc đang yêu cầu trả lại; cần xử lý yêu cầu trước khi tiếp tục');
}
async function closeTimers(db, taskId, userId) {
    if (!(0, exports.coordinationEnabled)())
        return;
    const where = 'taskId=?' + (userId === undefined ? '' : ' AND userId=?');
    const values = userId === undefined ? [taskId] : [taskId, userId];
    await db.query(`INSERT INTO task_time_entries(taskId,userId,actorName,startedAt,endedAt,seconds)
    SELECT taskId,userId,actorName,startedAt,LEAST(NOW(),DATE_ADD(startedAt,INTERVAL 12 HOUR)),
    GREATEST(0,LEAST(43200,TIMESTAMPDIFF(SECOND,startedAt,NOW()))) FROM task_timers WHERE ${where}`, values);
    await db.query('DELETE FROM task_timers WHERE ' + where, values);
}
//# sourceMappingURL=work-coordination-policy.js.map