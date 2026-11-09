import { closeTimers } from './work-coordination-policy';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { WorkActor } from './work-policy';
import { WorkService } from './work.service';
import { lockDependencyGraph } from './task-dependencies';
import {
  collaborationEnabled,
  assertIndependentReviewer,
} from './work-collaboration-policy';
import { assertOperationalText } from '../common/patient-data-policy';
@Injectable()
export class WorkCollaborationService {
  constructor(
    private readonly db: DataSource,
    private readonly work: WorkService,
  ) {}
  private ready() {
    if (!collaborationEnabled())
      throw new ServiceUnavailableException('Cộng tác công việc chưa được bật');
  }
  private locked(task: any) {
    if (
      task.status === 'done' ||
      ['submitted', 'approved'].includes(task.approvalState)
    )
      throw new ConflictException('Công việc đang khóa hoặc đã hoàn thành');
  }
  private manager(task: any, actor: WorkActor) {
    if (!['admin', 'manager', 'leader'].includes(actor.role))
      throw new ForbiddenException('Chỉ quản lý được thiết lập');
  }
  private planning(task: any, actor: WorkActor) {
    this.manager(task, actor);
    this.locked(task);
    if (task.status !== 'todo' || Number(task.progress) !== 0)
      throw new ConflictException('Chỉ cấu hình khi công việc chưa bắt đầu');
    if (task.createdById !== actor.id && actor.role !== 'admin')
      throw new ForbiddenException(
        'Chỉ người giao hoặc admin được cấu hình phê duyệt/checklist',
      );
  }
  private async tx<T>(fn: (db: EntityManager) => Promise<T>) {
    this.ready();
    return this.db.transaction(async (db) => {
      await db.query("SET time_zone='+07:00'");
      await lockDependencyGraph(db);
      return fn(db);
    });
  }
  private async audit(
    db: EntityManager,
    actor: WorkActor,
    task: any,
    action: string,
    before: any,
    after: any,
  ) {
    await db.query(
      "INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,beforeData,afterData) VALUES(?,?,?,'task',?,?,?,?,?)",
      [
        actor.id,
        actor.name || 'Người dùng',
        task.departmentId ?? null,
        task.id,
        action,
        task.title,
        JSON.stringify(before),
        JSON.stringify(after),
      ],
    );
  }
  async details(id: number, actor: WorkActor) {
    this.ready();
    const task = await this.work.task(id, actor);
    const participants = await this.db.query(
      'SELECT p.userId,u.name,u.role,u.isActive,u.departmentId FROM task_participants p JOIN users u ON u.id=p.userId WHERE p.taskId=?',
      [id],
    );
    const steps = await this.db.query(
      "SELECT s.position,s.reviewerId,u.name reviewerName,s.state,s.actedById,s.reason,DATE_FORMAT(s.actedAt,'%Y-%m-%dT%H:%i:%s+07:00') actedAt FROM task_approval_steps s LEFT JOIN users u ON u.id=s.reviewerId WHERE s.taskId=? ORDER BY s.position",
      [id],
    );
    const fields = await this.db.query(
      "SELECT id,title,completed,fieldType,lowerBound,upperBound,numberValue,signedById,DATE_FORMAT(signedAt,'%Y-%m-%dT%H:%i:%s+07:00') signedAt FROM task_checklist_items WHERE taskId=? ORDER BY sortOrder,id",
      [id],
    );
    const manage = ['admin', 'manager', 'leader'].includes(actor.role),
      unlocked =
        task.status !== 'done' &&
        !['submitted', 'approved'].includes(task.approvalState);
    const people = manage
      ? (await this.work.lookups(actor)).assignees.filter(
          (person: any) =>
            person.role === 'staff' &&
            person.departmentId === task.departmentId &&
            person.id !== task.assigneeId,
        )
      : [];
    const mentioned = await this.audience(task, actor, this.db);
    return {
      participants: participants.map((row: any) => ({
        userId: row.userId,
        name:
          row.isActive && row.departmentId === task.departmentId
            ? row.name
            : 'Không còn trong phạm vi',
        available: !!row.isActive && row.departmentId === task.departmentId,
      })),
      steps,
      fields,
      people,
      mentionPeople: mentioned,
      canEditMembers: manage && unlocked,
      canPlan:
        manage &&
        unlocked &&
        task.status === 'todo' &&
        Number(task.progress) === 0 &&
        (task.createdById === actor.id || actor.role === 'admin'),
      canFill:
        unlocked &&
        actor.role !== 'viewer' &&
        (actor.id === task.assigneeId ||
          actor.role === 'admin' ||
          task.createdById === actor.id ||
          participants.some(
            (row: any) =>
              row.userId === actor.id &&
              row.isActive &&
              row.departmentId === task.departmentId,
          )),
      canComment: actor.role !== 'viewer',
    };
  }
  async participants(id: number, userIds: number[], actor: WorkActor) {
    if (
      !Array.isArray(userIds) ||
      userIds.length > 20 ||
      new Set(userIds).size !== userIds.length ||
      userIds.some((id) => !Number.isSafeInteger(id) || id < 1)
    )
      throw new BadRequestException('Tối đa 20 người phối hợp không trùng');
    await this.tx(async (db) => {
      const task = await this.work.task(id, actor, db, true);
      this.manager(task, actor);
      this.locked(task);
      await this.work.validateAssignment(
        task.assigneeId,
        task.reviewerId,
        actor,
        db,
      );
      for (const userId of userIds) {
        const [person] = await db.query(
          "SELECT id FROM users WHERE id=? AND isActive=true AND role='staff' AND departmentId=?",
          [userId, task.departmentId ?? -1],
        );
        if (!person || userId === task.assigneeId || userId === task.reviewerId)
          throw new BadRequestException(
            'Người phối hợp phải là nhân viên cùng khoa, khác người phụ trách và người duyệt',
          );
        await this.work.validateAssignment(userId, undefined, actor, db);
      }
      const before = await db.query(
        'SELECT userId FROM task_participants WHERE taskId=?',
        [id],
      );
      for (const old of before)
        if (!userIds.includes(old.userId))
          await closeTimers(db, id, old.userId);
      await db.query('DELETE FROM task_participants WHERE taskId=?', [id]);
      for (const userId of userIds)
        await db.query(
          'INSERT INTO task_participants(taskId,userId) VALUES(?,?)',
          [id, userId],
        );
      await this.audit(db, actor, task, 'participants.update', before, {
        userIds,
      });
    });
    return this.details(id, actor);
  }
  async approvals(id: number, reviewerIds: number[], actor: WorkActor) {
    if (
      !Array.isArray(reviewerIds) ||
      reviewerIds.length > 5 ||
      new Set(reviewerIds).size !== reviewerIds.length ||
      reviewerIds.some((id) => !Number.isSafeInteger(id) || id < 1)
    )
      throw new BadRequestException(
        'Tối đa 5 cấp duyệt, mỗi cấp một người khác nhau',
      );
    await this.tx(async (db) => {
      const task = await this.work.task(id, actor, db, true);
      this.planning(task, actor);
      for (const reviewer of reviewerIds) {
        await assertIndependentReviewer(db, id, reviewer);
        await this.work.validateAssignment(
          task.assigneeId,
          reviewer,
          actor,
          db,
        );
      }
      const before = await db.query(
        'SELECT position,reviewerId FROM task_approval_steps WHERE taskId=? ORDER BY position',
        [id],
      );
      await db.query('DELETE FROM task_approval_steps WHERE taskId=?', [id]);
      for (let i = 0; i < reviewerIds.length; i++)
        await db.query(
          "INSERT INTO task_approval_steps(taskId,position,reviewerId,state) VALUES(?,?,?,'pending')",
          [id, i + 1, reviewerIds[i]],
        );
      await db.query(
        "UPDATE task_operations SET reviewerId=?,approvalState='draft' WHERE taskId=?",
        [reviewerIds[0] ?? null, id],
      );
      await this.audit(db, actor, task, 'approvals.configure', before, {
        reviewerIds,
      });
    });
    return this.details(id, actor);
  }
  async field(
    id: number,
    itemId: number,
    dto: { type: string; min?: number; max?: number },
    actor: WorkActor,
  ) {
    if (
      !['tick', 'number', 'signature'].includes(dto.type) ||
      (dto.min !== undefined && !Number.isFinite(dto.min)) ||
      (dto.max !== undefined && !Number.isFinite(dto.max)) ||
      (dto.min !== undefined && dto.max !== undefined && dto.min > dto.max)
    )
      throw new BadRequestException('Cấu hình trường không hợp lệ');
    await this.tx(async (db) => {
      const task = await this.work.task(id, actor, db, true);
      this.planning(task, actor);
      const [item] = await db.query(
        'SELECT id,fieldType,lowerBound,upperBound,completed FROM task_checklist_items WHERE taskId=? AND id=?',
        [id, itemId],
      );
      if (!item) throw new NotFoundException('Không tìm thấy mục checklist');
      if (item.completed)
        throw new ConflictException('Không đổi kiểu mục đã hoàn thành');
      await db.query(
        'UPDATE task_checklist_items SET fieldType=?,lowerBound=?,upperBound=?,numberValue=NULL,signedById=NULL,signedAt=NULL WHERE id=?',
        [
          dto.type,
          dto.type === 'number' ? (dto.min ?? null) : null,
          dto.type === 'number' ? (dto.max ?? null) : null,
          itemId,
        ],
      );
      await this.audit(db, actor, task, 'field.configure', item, {
        itemId,
        ...dto,
      });
    });
    return this.details(id, actor);
  }
  private async audience(
    task: any,
    actor: WorkActor,
    db: DataSource | EntityManager,
  ) {
    const members = await db.query(
      'SELECT userId FROM task_participants WHERE taskId=?',
      [task.id],
    );
    const ids = [
      ...new Set<number>(
        [
          task.assigneeId,
          actor.id,
          task.reviewerId,
          task.createdById,
          ...members.map((row: any) => row.userId),
        ].filter(Boolean),
      ),
    ];
    return db.query(
      `SELECT u.id,u.name FROM users u JOIN tasks t ON t.id=? JOIN users owner ON owner.id=t.assigneeId
     WHERE u.id IN (${ids.map(() => '?').join(',')}) AND u.isActive=true AND (
      u.role IN ('admin','viewer') OR (u.role='manager' AND u.departmentId=owner.departmentId)
      OR (u.role='leader' AND u.departmentId=owner.departmentId AND (u.id=t.assigneeId OR EXISTS(SELECT 1 FROM organization_teams team JOIN organization_members member ON member.teamId=team.id WHERE team.leaderId=u.id AND team.active=true AND team.departmentId=owner.departmentId AND member.userId=t.assigneeId)))
      OR (u.role='staff' AND (u.id=t.assigneeId OR (u.departmentId=owner.departmentId AND EXISTS(SELECT 1 FROM task_participants p WHERE p.taskId=t.id AND p.userId=u.id))))
     ) ORDER BY u.name`,
      [task.id, ...ids],
    );
  }
  async comments(id: number, actor: WorkActor, rawPage = 1) {
    this.ready();
    await this.work.task(id, actor);
    const page = Math.max(
      1,
      Math.min(100000, Math.trunc(Number(rawPage) || 1)),
    );
    const [count] = await this.db.query(
      'SELECT COUNT(*) total FROM task_comments WHERE taskId=? AND deletedAt IS NULL',
      [id],
    );
    const items = await this.db.query(
      "SELECT id,authorId,authorName,body,mentions,DATE_FORMAT(createdAt,'%Y-%m-%dT%H:%i:%s+07:00') createdAt FROM task_comments WHERE taskId=? AND deletedAt IS NULL ORDER BY id DESC LIMIT 20 OFFSET ?",
      [id, (page - 1) * 20],
    );
    return { items, total: Number(count.total), page };
  }
  async comment(
    id: number,
    body: string,
    mentions: number[],
    actor: WorkActor,
  ) {
    body = String(body).trim();
    if (
      body.length < 1 ||
      body.length > 2000 ||
      !Array.isArray(mentions) ||
      mentions.length > 20 ||
      new Set(mentions).size !== mentions.length
    )
      throw new BadRequestException(
        'Bình luận tối đa 2000 ký tự và 20 người được nhắc',
      );
    assertOperationalText(body);
    return this.tx(async (db) => {
      const task = await this.work.task(id, actor, db, true);
      const eligible = await this.audience(task, actor, db);
      if (
        mentions.some(
          (userId) => !eligible.some((person: any) => person.id === userId),
        )
      )
        throw new ForbiddenException('Chỉ nhắc người đang tham gia công việc');
      const result = await db.query(
        'INSERT INTO task_comments(taskId,authorId,authorName,body,mentions) VALUES(?,?,?,?,?)',
        [
          id,
          actor.id,
          actor.name || 'Người dùng',
          body,
          JSON.stringify(mentions),
        ],
      );
      for (const userId of mentions.filter((userId) => userId !== actor.id))
        await db.query(
          "INSERT IGNORE INTO notifications(taskId,userId,title,message,type,notificationDate,eventKey,href) SELECT ?,?,'Bạn được nhắc trong công việc',?,'mention',DATE(NOW()),?,? WHERE COALESCE((SELECT mentions FROM notification_preferences WHERE userId=?),true)=true",
          [
            id,
            userId,
            task.title,
            'comment:' + result.insertId,
            '/workflow/tasks/' + id,
            userId,
          ],
        );
      await this.audit(db, actor, task, 'comment.create', null, {
        commentId: Number(result.insertId),
        mentions,
      });
      return { id: Number(result.insertId) };
    });
  }
  async removeComment(id: number, commentId: number, actor: WorkActor) {
    return this.tx(async (db) => {
      const task = await this.work.task(id, actor, db, true);
      const [comment] = await db.query(
        'SELECT authorId,body FROM task_comments WHERE id=? AND taskId=? AND deletedAt IS NULL',
        [commentId, id],
      );
      if (!comment) throw new NotFoundException('Không tìm thấy bình luận');
      if (actor.id !== comment.authorId && actor.role !== 'admin')
        throw new ForbiddenException(
          'Chỉ tác giả hoặc admin được xóa bình luận',
        );
      await db.query('UPDATE task_comments SET deletedAt=NOW() WHERE id=?', [
        commentId,
      ]);
      await this.audit(
        db,
        actor,
        task,
        'comment.delete',
        { commentId, body: comment.body },
        null,
      );
      return { deleted: true };
    });
  }
}
