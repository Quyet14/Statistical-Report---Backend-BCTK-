import {
  Controller,
  Get,
  Req,
  UseGuards,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { workScope, WorkActor, vietnamDay } from './work-policy';
import { delegatedReviewSql } from './review-delegation-policy';
import { coordinationEnabled } from './work-coordination-policy';
import { collaborationEnabled } from './work-collaboration-policy';
@Controller('work/dashboard')
@UseGuards(JwtAuthGuard, RolesGuard)
export class WorkDashboardController {
  constructor(private readonly db: DataSource) {}
  @Get('capabilities') capabilities() {
    return {
      enabled:
        process.env.ROLE_DASHBOARD_ENABLED === 'true' &&
        process.env.WORK_FOUNDATION_ENABLED === 'true',
    };
  }
  @Get() async overview(@Req() req: { user: WorkActor }) {
    if (!this.capabilities().enabled)
      throw new ServiceUnavailableException('Tổng quan vai trò chưa được bật');
    const actor = req.user,
      scope = workScope(actor),
      today = vietnamDay(),
      range = new Date(today + 'T00:00:00Z');
    range.setUTCDate(range.getUTCDate() - 6);
    const since = range.toISOString().slice(0, 10),
      delegated = delegatedReviewSql(actor);
    const from =
      ' FROM tasks t JOIN users u ON u.id=t.assigneeId LEFT JOIN departments d ON d.id=u.departmentId LEFT JOIN task_operations m ON m.taskId=t.id WHERE m.deletedAt IS NULL AND (' +
      scope.sql +
      ')';
    const [raw] = await this.db.query(
      "SELECT COUNT(*) total,SUM(t.status='done') completed,SUM(t.status='doing') doing,SUM(t.status='todo') waiting,SUM(t.status<>'done' AND t.dueDate<?) overdue,SUM(t.status<>'done' AND t.dueDate=?) dueToday,SUM(m.approvalState='submitted') awaitingApproval,COUNT(DISTINCT u.departmentId) departments,COUNT(DISTINCT u.id) people" +
        from,
      [today, today, ...scope.values],
    );
    const [own] = await this.db.query(
      'SELECT COUNT(*) total' +
        from +
        " AND m.approvalState='submitted' AND (m.reviewerId=? OR (" +
        delegated.sql +
        '))',
      [...scope.values, actor.id, ...delegated.values],
    );
    const counts = Object.fromEntries(
      Object.entries(raw).map(([key, value]) => [key, Number(value || 0)]),
    );
    const completed = await this.db.query(
      "SELECT DATE_FORMAT(m.completedAt,'%Y-%m-%d') day,COUNT(*) total" +
        from +
        " AND t.status='done' AND m.completedAt>=? AND m.completedAt<DATE_ADD(?,INTERVAL 1 DAY) GROUP BY DATE(m.completedAt) ORDER BY 1",
      [...scope.values, since, today],
    );
    const distribution =
      actor.role === 'staff'
        ? []
        : await this.db.query(
            'SELECT ' +
              (['admin', 'viewer'].includes(actor.role)
                ? "u.departmentId id,COALESCE(d.name,'Chưa gán khoa') name"
                : 'u.id,u.name') +
              ",COUNT(*) total,SUM(t.status='done') completed,SUM(t.status<>'done' AND t.dueDate<?) overdue" +
              from +
              ' GROUP BY ' +
              (['admin', 'viewer'].includes(actor.role)
                ? 'u.departmentId,d.name'
                : 'u.id,u.name') +
              ' ORDER BY overdue DESC,total DESC LIMIT 8',
            [today, ...scope.values],
          );
    let timeSeconds = 0,
      pendingHandoffs = 0,
      requiredFields = 0;
    if (coordinationEnabled()) {
      const start = today + ' 00:00:00',
        finish = today + ' 23:59:59';
      const [time] = await this.db.query(
        'SELECT COALESCE(SUM(GREATEST(0,LEAST(seconds,TIMESTAMPDIFF(SECOND,GREATEST(startedAt,?),LEAST(endedAt,?))))),0) seconds FROM task_time_entries WHERE userId=? AND endedAt>=? AND startedAt<=?',
        [start, finish, actor.id, start, finish],
      );
      timeSeconds = Number(time.seconds);
      const [active] = await this.db.query(
        'SELECT COALESCE(SUM(GREATEST(0,TIMESTAMPDIFF(SECOND,GREATEST(startedAt,?),LEAST(DATE_ADD(startedAt,INTERVAL 12 HOUR),DATE_ADD(UTC_TIMESTAMP(),INTERVAL 7 HOUR),?)))),0) seconds FROM task_timers WHERE userId=?',
        [start, finish, actor.id],
      );
      timeSeconds += Number(active.seconds);
      const [handoffs] = await this.db.query(
        "SELECT COUNT(*) total FROM work_handoffs WHERE state='pending' AND (initiatorId=? OR receiverId=?)",
        [actor.id, actor.id],
      );
      pendingHandoffs = Number(handoffs.total);
    }
    if (collaborationEnabled()) {
      const [fields] = await this.db.query(
        'SELECT COUNT(*) total FROM task_checklist_items i JOIN tasks t ON t.id=i.taskId JOIN users u ON u.id=t.assigneeId LEFT JOIN task_operations m ON m.taskId=t.id WHERE m.deletedAt IS NULL AND (' +
          scope.sql +
          ") AND i.completed=false AND i.fieldType IN ('number','signature')",
        scope.values,
      );
      requiredFields = Number(fields.total);
    }
    return {
      role: actor.role,
      departmentId: actor.departmentId ?? null,
      day: today,
      since,
      counts,
      myAwaitingApproval: Number(own.total),
      pendingHandoffs,
      timeSeconds,
      requiredFields,
      trend: completed.map((row: any) => ({
        day: row.day,
        total: Number(row.total),
      })),
      distribution: distribution.map((row: any) => ({
        ...row,
        total: Number(row.total),
        completed: Number(row.completed),
        overdue: Number(row.overdue),
      })),
    };
  }
}
