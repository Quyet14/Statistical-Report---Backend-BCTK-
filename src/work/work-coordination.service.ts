import {
  collaborationEnabled,
  isContributor,
  workflowNotice,
} from './work-collaboration-policy';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { WorkService } from './work.service';
import { WorkActor } from './work-policy';
import {
  assertDependenciesComplete,
  lockDependencyGraph,
} from './task-dependencies';
import {
  assertNotReturned,
  closeTimers,
  coordinationEnabled,
} from './work-coordination-policy';
import { assertOperationalText } from '../common/patient-data-policy';
const decode = (v: any) => (typeof v === 'string' ? JSON.parse(v) : v);
@Injectable()
export class WorkCoordinationService {
  constructor(
    private readonly db: DataSource,
    private readonly work: WorkService,
  ) {}
  private ready() {
    if (!coordinationEnabled())
      throw new ServiceUnavailableException(
        'Chức năng điều phối mở rộng chưa được bật',
      );
  }
  private manage(actor: WorkActor) {
    if (!['admin', 'manager', 'leader'].includes(actor.role))
      throw new ForbiddenException('Chỉ người quản lý được thực hiện');
  }
  private writable(task: any) {
    if (
      task.status === 'done' ||
      ['submitted', 'approved'].includes(task.approvalState)
    )
      throw new ConflictException('Công việc đã hoàn thành hoặc đang khóa');
  }
  private reason(value: string) {
    const reason = String(value ?? '').trim();
    if (reason.length < 3 || reason.length > 1000)
      throw new BadRequestException('Lý do cần từ 3 đến 1000 ký tự');
    assertOperationalText(reason);
    return reason;
  }
  private ids(values: number[]) {
    if (
      !Array.isArray(values) ||
      !values.length ||
      values.length > 200 ||
      values.some((n) => !Number.isSafeInteger(n) || n < 1) ||
      new Set(values).size !== values.length
    )
      throw new BadRequestException(
        'Chọn từ 1 đến 200 công việc không trùng nhau',
      );
    return [...values].sort((a, b) => a - b);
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
    const [detail] = await this.db.query(
      'SELECT estimateMinutes,returnRequestedBy,returnReason FROM task_work_details WHERE taskId=?',
      [id],
    );
    const [sum] = await this.db.query(
      'SELECT COALESCE(SUM(seconds),0) seconds FROM task_time_entries WHERE taskId=?',
      [id],
    );
    const activeTimers = await this.db.query(
      "SELECT userId,actorName,DATE_FORMAT(startedAt,'%Y-%m-%dT%H:%i:%s+07:00') startedAt,GREATEST(0,LEAST(43200,TIMESTAMPDIFF(SECOND,startedAt,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 7 HOUR)))) seconds FROM task_timers WHERE taskId=?",
      [id],
    );
    const active = activeTimers.find((timer: any) => timer.userId === actor.id);
    const contributor = await isContributor(this.db, id, actor.id);
    const entries = await this.db.query(
      "SELECT id,userId,actorName,seconds,DATE_FORMAT(startedAt,'%Y-%m-%dT%H:%i:%s+07:00') startedAt,DATE_FORMAT(endedAt,'%Y-%m-%dT%H:%i:%s+07:00') endedAt FROM task_time_entries WHERE taskId=? ORDER BY id DESC LIMIT 20",
      [id],
    );
    const unlocked =
      task.status !== 'done' &&
      !['submitted', 'approved'].includes(task.approvalState);
    return {
      estimateMinutes: Number(detail?.estimateMinutes || 0),
      totalSeconds:
        Number(sum.seconds) +
        activeTimers.reduce(
          (sum: number, timer: any) => sum + Number(timer.seconds),
          0,
        ),
      activeTimer: active || null,
      activeTimers,
      entries,
      returnRequestedBy: detail?.returnRequestedBy || null,
      returnReason: detail?.returnReason || null,
      canManage: ['admin', 'manager', 'leader'].includes(actor.role),
      canStart:
        unlocked &&
        (task.assigneeId === actor.id || contributor) &&
        actor.role !== 'viewer' &&
        !detail?.returnRequestedBy,
      canReturn:
        unlocked &&
        task.assigneeId === actor.id &&
        actor.role !== 'viewer' &&
        !detail?.returnRequestedBy,
      canWithdraw: detail?.returnRequestedBy === actor.id,
      canTransfer:
        unlocked && ['admin', 'manager', 'leader'].includes(actor.role),
    };
  }
  async estimate(id: number, minutes: number, actor: WorkActor) {
    this.manage(actor);
    if (!Number.isSafeInteger(minutes) || minutes < 0 || minutes > 43200)
      throw new BadRequestException('Ước lượng từ 0 đến 43200 phút');
    await this.tx(async (db) => {
      const task = await this.work.task(id, actor, db, true);
      this.writable(task);
      const [old] = await db.query(
        'SELECT estimateMinutes FROM task_work_details WHERE taskId=?',
        [id],
      );
      await db.query(
        'INSERT INTO task_work_details(taskId,estimateMinutes) VALUES(?,?) ON DUPLICATE KEY UPDATE estimateMinutes=VALUES(estimateMinutes)',
        [id, minutes],
      );
      await this.audit(
        db,
        actor,
        task,
        'estimate.update',
        { minutes: Number(old?.estimateMinutes || 0) },
        { minutes },
      );
    });
    return this.details(id, actor);
  }
  async start(id: number, actor: WorkActor) {
    await this.tx(async (db) => {
      const task = await this.work.task(id, actor, db, true);
      this.writable(task);
      if (
        (task.assigneeId !== actor.id &&
          !(await isContributor(db, id, actor.id))) ||
        actor.role === 'viewer'
      )
        throw new ForbiddenException('Chỉ người thực hiện được bắt đầu đo giờ');
      await assertDependenciesComplete(db, id);
      await assertNotReturned(db, id);
      const [active] = await db.query(
        'SELECT taskId,TIMESTAMPDIFF(SECOND,startedAt,NOW()) seconds FROM task_timers WHERE userId=? FOR UPDATE',
        [actor.id],
      );
      if (active && Number(active.seconds) >= 43200)
        await closeTimers(db, active.taskId, actor.id);
      else if (active)
        throw new ConflictException(
          'Bạn đang đo giờ một công việc. Hãy dừng trước khi bắt đầu phiên mới',
        );
      await db.query(
        'INSERT INTO task_timers(userId,taskId,actorName,startedAt) VALUES(?,?,?,NOW())',
        [actor.id, id, actor.name || 'Người dùng'],
      );
      await db.query("UPDATE tasks SET status='doing' WHERE id=?", [id]);
      await this.audit(db, actor, task, 'timer.start', null, {
        userId: actor.id,
      });
    });
    return this.details(id, actor);
  }
  async stop(actor: WorkActor) {
    return this.tx(async (db) => {
      const [timer] = await db.query(
        'SELECT taskId FROM task_timers WHERE userId=? FOR UPDATE',
        [actor.id],
      );
      if (timer) await closeTimers(db, timer.taskId, actor.id);
      return { stopped: true };
    });
  }
  async requestReturn(id: number, reason: string, actor: WorkActor) {
    reason = this.reason(reason);
    await this.tx(async (db) => {
      const task = await this.work.task(id, actor, db, true);
      this.writable(task);
      if (task.assigneeId !== actor.id || actor.role === 'viewer')
        throw new ForbiddenException(
          'Chỉ người thực hiện được yêu cầu trả việc',
        );
      await assertNotReturned(db, id);
      await closeTimers(db, id);
      await db.query(
        'INSERT INTO task_work_details(taskId,returnRequestedBy,returnReason,returnedAt) VALUES(?,?,?,NOW()) ON DUPLICATE KEY UPDATE returnRequestedBy=VALUES(returnRequestedBy),returnReason=VALUES(returnReason),returnedAt=NOW()',
        [id, actor.id, reason],
      );
      await this.audit(db, actor, task, 'return.request', null, { reason });
    });
    return this.details(id, actor);
  }
  async resolveReturn(id: number, reason: string, actor: WorkActor) {
    reason = this.reason(reason);
    await this.tx(async (db) => {
      const task = await this.work.task(id, actor, db, true);
      const [old] = await db.query(
        'SELECT returnRequestedBy,returnReason FROM task_work_details WHERE taskId=?',
        [id],
      );
      if (!old?.returnRequestedBy)
        throw new ConflictException('Không có yêu cầu trả việc đang chờ');
      if (old.returnRequestedBy !== actor.id) this.manage(actor);
      await db.query(
        'UPDATE task_work_details SET returnRequestedBy=NULL,returnReason=NULL,returnedAt=NULL WHERE taskId=?',
        [id],
      );
      await this.audit(db, actor, task, 'return.resolve', old, { reason });
    });
    return this.details(id, actor);
  }
  private async validateTransfer(
    db: EntityManager,
    ids: number[],
    receiverId: number,
    actor: WorkActor,
  ) {
    this.manage(actor);
    const tasks: any[] = [];
    for (const id of ids) {
      const task = await this.work.task(id, actor, db, true);
      this.writable(task);
      if (task.assigneeId === receiverId)
        throw new BadRequestException(
          'Người nhận đã là người thực hiện một việc được chọn',
        );
      await this.work.validateAssignment(
        receiverId,
        task.reviewerId,
        actor,
        db,
      );
      if (collaborationEnabled()) {
        const steps = await db.query(
          'SELECT reviewerId FROM task_approval_steps WHERE taskId=?',
          [id],
        );
        for (const step of steps)
          await this.work.validateAssignment(
            receiverId,
            step.reviewerId,
            actor,
            db,
          );
      }
      tasks.push(task);
    }
    return tasks;
  }
  private async move(
    db: EntityManager,
    tasks: any[],
    receiverId: number,
    reason: string,
    actor: WorkActor,
    handoffId?: number,
  ) {
    for (const task of tasks) {
      await closeTimers(db, task.id);
      await db.query('UPDATE tasks SET assigneeId=? WHERE id=?', [
        receiverId,
        task.id,
      ]);
      if (collaborationEnabled())
        await db.query(
          'DELETE FROM task_participants WHERE taskId=? AND userId=?',
          [task.id, receiverId],
        );
      await db.query(
        'UPDATE task_work_details SET returnRequestedBy=NULL,returnReason=NULL,returnedAt=NULL WHERE taskId=?',
        [task.id],
      );
      await this.audit(
        db,
        actor,
        task,
        'assignment.transfer',
        { assigneeId: task.assigneeId },
        { assigneeId: receiverId, reason, handoffId: handoffId ?? null },
      );
    }
  }
  async transfer(
    id: number,
    receiverId: number,
    reason: string,
    actor: WorkActor,
  ) {
    reason = this.reason(reason);
    await this.tx(async (db) => {
      const tasks = await this.validateTransfer(db, [id], receiverId, actor);
      await this.move(db, tasks, receiverId, reason, actor);
    });
    return { transferred: true };
  }
  async createHandoff(
    taskIds: number[],
    receiverId: number,
    reason: string,
    actor: WorkActor,
  ) {
    const ids = this.ids(taskIds);
    reason = this.reason(reason);
    return this.tx(async (db) => {
      const tasks = await this.validateTransfer(db, ids, receiverId, actor);
      const result = await db.query(
        "INSERT INTO work_handoffs(initiatorId,receiverId,reason,state,tasks) VALUES(?,?,?,'pending',?)",
        [
          actor.id,
          receiverId,
          reason,
          JSON.stringify(
            tasks.map((t) => ({ id: t.id, assigneeId: t.assigneeId })),
          ),
        ],
      );
      for (const task of tasks)
        await this.audit(db, actor, task, 'handoff.request', null, {
          handoffId: result.insertId,
          receiverId,
          reason,
        });
      await workflowNotice(
        db,
        tasks[0].id,
        receiverId,
        'handoff',
        'Bạn có đề nghị bàn giao công việc',
        tasks.length + ' công việc chờ tiếp nhận',
        '/workflow/handoffs',
        'handoff:' + result.insertId + ':request',
      );
      return { id: Number(result.insertId), state: 'pending' };
    });
  }
  async handoffs(actor: WorkActor, page = 1) {
    this.ready();
    page = Math.max(1, Math.min(100000, Math.trunc(Number(page) || 1)));
    const where = '(h.initiatorId=? OR h.receiverId=?)';
    const [count] = await this.db.query(
      'SELECT COUNT(*) total FROM work_handoffs h WHERE ' + where,
      [actor.id, actor.id],
    );
    const items = await this.db.query(
      "SELECT h.id,h.initiatorId,h.receiverId,h.reason,h.state,JSON_LENGTH(h.tasks) taskCount,u.name initiatorName,r.name receiverName,DATE_FORMAT(h.createdAt,'%Y-%m-%dT%H:%i:%s+07:00') createdAt FROM work_handoffs h LEFT JOIN users u ON u.id=h.initiatorId LEFT JOIN users r ON r.id=h.receiverId WHERE " +
        where +
        ' ORDER BY h.id DESC LIMIT 20 OFFSET ?',
      [actor.id, actor.id, (page - 1) * 20],
    );
    return { items, total: Number(count.total), page };
  }
  private async proposal(
    id: number,
    actor: WorkActor,
    db: DataSource | EntityManager,
  ) {
    const [row] = await db.query('SELECT * FROM work_handoffs WHERE id=?', [
      id,
    ]);
    if (!row || ![row.initiatorId, row.receiverId].includes(actor.id))
      throw new NotFoundException('Không tìm thấy bàn giao');
    return row;
  }
  private async proposer(row: any, db: EntityManager) {
    const [owner] = await db.query(
      'SELECT id,name,role,departmentId,isActive FROM users WHERE id=?',
      [row.initiatorId],
    );
    if (!owner?.isActive)
      throw new ConflictException('Người đề nghị không còn hoạt động');
    this.manage(owner);
    return owner;
  }
  async handoffDetail(id: number, actor: WorkActor) {
    return this.tx(async (db) => {
      const row = await this.proposal(id, actor, db);
      if (row.state !== 'pending')
        throw new ConflictException('Bàn giao đã xử lý');
      const owner = await this.proposer(row, db);
      const previous = decode(row.tasks);
      const tasks = await this.validateTransfer(
        db,
        previous.map((t: any) => t.id),
        row.receiverId,
        owner,
      );
      if (tasks.some((t, i) => t.assigneeId !== previous[i].assigneeId))
        throw new ConflictException(
          'Người thực hiện đã thay đổi; cần lập bàn giao mới',
        );
      return {
        id: row.id,
        items: tasks.map((t) => ({
          id: t.id,
          title: t.title,
          assignee: t.assignee,
          progress: Number(t.progress),
        })),
      };
    });
  }
  async decideHandoff(
    id: number,
    action: string,
    reason: string,
    actor: WorkActor,
  ) {
    reason = this.reason(reason);
    return this.tx(async (db) => {
      const row = await this.proposal(id, actor, db);
      if (
        action === 'cancel'
          ? actor.id !== row.initiatorId
          : actor.id !== row.receiverId
      )
        throw new ForbiddenException('Không được xử lý bàn giao này');
      if (row.state !== 'pending')
        throw new ConflictException('Bàn giao đã xử lý');
      if (action === 'accept') {
        const owner = await this.proposer(row, db);
        const previous = decode(row.tasks);
        const tasks = await this.validateTransfer(
          db,
          previous.map((t: any) => t.id),
          row.receiverId,
          owner,
        );
        if (tasks.some((t, i) => t.assigneeId !== previous[i].assigneeId))
          throw new ConflictException(
            'Người thực hiện đã thay đổi; cần lập bàn giao mới',
          );
        await this.move(db, tasks, row.receiverId, row.reason, owner, id);
        for (const task of tasks)
          await this.audit(db, actor, task, 'handoff.accept', null, {
            handoffId: id,
            reason,
          });
      }
      const state =
        action === 'accept'
          ? 'accepted'
          : action === 'reject'
            ? 'rejected'
            : action === 'cancel'
              ? 'cancelled'
              : null;
      if (!state) throw new BadRequestException('Thao tác không hợp lệ');
      await db.query(
        'UPDATE work_handoffs SET state=?,decisionReason=?,decidedAt=NOW() WHERE id=?',
        [state, reason, id],
      );
      const reference = decode(row.tasks)[0];
      if (reference)
        await workflowNotice(
          db,
          reference.id,
          actor.id === row.receiverId ? row.initiatorId : row.receiverId,
          'handoff',
          'Đề nghị bàn giao đã được xử lý',
          'Bàn giao #' + id + ' · ' + state,
          '/workflow/handoffs',
          'handoff:' + id + ':' + state,
        );
      return { id, state };
    });
  }
}
