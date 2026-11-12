"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.reviewDelegationEnabled = void 0;
exports.delegatedReviewSql = delegatedReviewSql;
exports.canReviewForOwner = canReviewForOwner;
const task_dependencies_1 = require("./task-dependencies");
const reviewDelegationEnabled = () => (0, task_dependencies_1.dependenciesEnabled)() && process.env.REVIEW_DELEGATION_ENABLED === 'true';
exports.reviewDelegationEnabled = reviewDelegationEnabled;
function delegatedReviewSql(actor) {
    if (!(0, exports.reviewDelegationEnabled)() ||
        !['admin', 'manager', 'leader'].includes(actor.role))
        return { sql: '1=0', values: [] };
    return {
        sql: `t.assigneeId<>? AND EXISTS(SELECT 1 FROM review_delegations rd JOIN users owner ON owner.id=rd.ownerId
    WHERE rd.ownerId=m.reviewerId AND rd.delegateId=? AND rd.active=true AND owner.isActive=true
    AND DATE(DATE_ADD(UTC_TIMESTAMP(),INTERVAL 7 HOUR)) BETWEEN rd.fromDate AND rd.toDate
    AND (owner.role='admin' OR (owner.role='manager' AND owner.departmentId=u.departmentId)
      OR (owner.role='leader' AND owner.departmentId=u.departmentId AND EXISTS(SELECT 1 FROM organization_teams team
        JOIN organization_members member ON member.teamId=team.id WHERE team.leaderId=owner.id AND team.active=true
        AND team.departmentId=u.departmentId AND member.userId=t.assigneeId))))`,
        values: [actor.id, actor.id],
    };
}
async function canReviewForOwner(db, id, actor) {
    const rule = delegatedReviewSql(actor);
    if (rule.sql === '1=0')
        return false;
    const rows = await db.query('SELECT t.id FROM tasks t JOIN users u ON u.id=t.assigneeId JOIN task_operations m ON m.taskId=t.id WHERE t.id=? AND m.deletedAt IS NULL AND (' +
        rule.sql +
        ')', [id, ...rule.values]);
    return rows.length > 0;
}
//# sourceMappingURL=review-delegation-policy.js.map