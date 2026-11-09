import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { WorkService } from './work.service';
import { WorkActor, workScope } from './work-policy';
import {
  assertNoDependencyCycle,
  dependenciesEnabled,
  lockDependencyGraph,
} from './task-dependencies';

@Injectable()
export class TaskDependenciesService {
  constructor(
    private readonly db: DataSource,
    private readonly work: WorkService,
  ) {}
  private requireFeature() {
    if (!dependenciesEnabled())
      throw new ServiceUnavailableException(
        'Chức năng phụ thuộc công việc chưa được bật',
      );
  }
  private editable(task: any, actor: WorkActor) {
    return (
      ['admin', 'manager', 'leader'].includes(actor.role) &&
      task.status === 'todo' &&
      Number(task.progress) === 0 &&
      !['submitted', 'approved'].includes(task.approvalState)
    );
  }
  async get(id: number, actor: WorkActor) {
    this.requireFeature();
    const task = await this.work.task(id, actor);
    const scope = workScope(actor);
    const rows = await this.db.query(
      `SELECT e.dependencyId id,
        CASE WHEN (${scope.sql}) AND m.deletedAt IS NULL THEN t.title ELSE NULL END title,
        CASE WHEN t.id IS NOT NULL AND t.status='done' AND m.deletedAt IS NULL
          AND (m.reviewerId IS NULL OR m.approvalState='approved') THEN 1 ELSE 0 END completed
       FROM task_dependencies e LEFT JOIN tasks t ON t.id=e.dependencyId
       LEFT JOIN users u ON u.id=t.assigneeId LEFT JOIN task_operations m ON m.taskId=t.id
       WHERE e.taskId=? ORDER BY e.dependencyId`,
      [...scope.values, id],
    );
    const items = rows.map((row: any) => ({
      id: Number(row.id),
      title: row.title,
      completed: !!Number(row.completed),
    }));
    return {
      items,
      blocked: items.some((row) => !row.completed),
      canEdit: this.editable(task, actor),
    };
  }
  async save(id: number, parentIds: number[], actor: WorkActor) {
    this.requireFeature();
    if (!['admin', 'manager', 'leader'].includes(actor.role))
      throw new ForbiddenException(
        'Chỉ người quản lý được đặt phụ thuộc công việc',
      );
    if (
      !Array.isArray(parentIds) ||
      parentIds.length > 50 ||
      parentIds.some((n) => !Number.isSafeInteger(n) || n < 1)
    )
      throw new BadRequestException('Tối đa 50 công việc tiên quyết hợp lệ');
    const ids = [...new Set(parentIds)].sort((a, b) => a - b);
    await this.db.transaction(async (db) => {
      await db.query("SET time_zone = '+07:00'");
      await lockDependencyGraph(db);
      const task = await this.work.task(id, actor, db, true);
      if (!this.editable(task, actor))
        throw new BadRequestException(
          'Chỉ thay đổi phụ thuộc khi công việc chưa bắt đầu và chưa khóa',
        );
      for (const parentId of ids) await this.work.task(parentId, actor, db);
      await assertNoDependencyCycle(db, id, ids);
      const before = await db.query(
        'SELECT dependencyId FROM task_dependencies WHERE taskId=? ORDER BY dependencyId',
        [id],
      );
      await db.query('DELETE FROM task_dependencies WHERE taskId=?', [id]);
      for (const parentId of ids)
        await db.query(
          'INSERT INTO task_dependencies(taskId,dependencyId,createdById) VALUES(?,?,?)',
          [id, parentId, actor.id],
        );
      await db.query(
        `INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,beforeData,afterData)
         VALUES(?,?,?,'task',?,'dependencies.update',?,?,?)`,
        [
          actor.id,
          actor.name || 'Người dùng',
          task.departmentId ?? null,
          id,
          task.title,
          JSON.stringify({
            dependencyIds: before.map((row: any) => Number(row.dependencyId)),
          }),
          JSON.stringify({ dependencyIds: ids }),
        ],
      );
    });
    return this.get(id, actor);
  }
}
