import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import { createHash } from 'node:crypto';
import * as jwt from 'jsonwebtoken';
import { DataSource, EntityManager } from 'typeorm';
import { jwtSecret } from '../common/security-config';
import { WorkActor } from './work-policy';
import { WorkService } from './work.service';
import { collaborationEnabled } from './work-collaboration-policy';
import { lockDependencyGraph } from './task-dependencies';
export const offlineEnabled = () =>
  collaborationEnabled() && process.env.OFFLINE_TASKS_ENABLED === 'true';
type Change = { id: number; completed: boolean };
@Injectable()
export class WorkOfflineService {
  constructor(
    private readonly db: DataSource,
    private readonly work: WorkService,
  ) {}
  private ready(actor: WorkActor) {
    if (!offlineEnabled())
      throw new ServiceUnavailableException('Ngoại tuyến chưa được bật');
    if (actor.role === 'viewer')
      throw new ForbiddenException(
        'Tài khoản chỉ xem không dùng chỉnh sửa ngoại tuyến',
      );
  }
  private own(task: any, actor: WorkActor) {
    if (task.assigneeId !== actor.id && !task.isParticipant)
      throw new ForbiddenException(
        'Chỉ lưu ngoại tuyến công việc bạn trực tiếp thực hiện hoặc phối hợp',
      );
  }
  private hash(task: any) {
    return createHash('sha256')
      .update(
        JSON.stringify({
          id: Number(task.id),
          title: task.title,
          assigneeId: task.assigneeId,
          reviewerId: task.reviewerId ?? null,
          approvalState: task.approvalState ?? 'draft',
          status: task.status,
          progress: Number(task.progress),
          dueDate: task.dueDate ?? null,
          items: [...task.checklist]
            .sort((a, b) => a.id - b.id)
            .map((i) => ({
              id: Number(i.id),
              title: i.title,
              completed: !!i.completed,
              fieldType: i.fieldType ?? 'tick',
              numberValue: i.numberValue == null ? null : Number(i.numberValue),
              signedById: i.signedById ?? null,
              outcome: i.outcome ?? null,
            })),
        }),
      )
      .digest('hex');
  }
  private async version(
    actor: WorkActor,
    db: DataSource | EntityManager = this.db,
  ) {
    const [user] = await db.query(
      'SELECT tokenVersion FROM users WHERE id=? AND isActive=true',
      [actor.id],
    );
    if (!user) throw new ForbiddenException('Tài khoản không còn hoạt động');
    return Number(user.tokenVersion || 0);
  }
  private snapshot(task: any, actor: WorkActor, version: number) {
    return {
      id: Number(task.id),
      title: task.title,
      status: task.status,
      progress: Number(task.progress),
      locked: !!task.locked && task.status!=='done',
      dueDate: task.dueDate ?? null,
      reviewerId: task.reviewerId ?? null,
      items: task.checklist.map((item: any) => ({
        id: Number(item.id),
        title: item.title,
        completed: !!item.completed,
        type: item.fieldType ?? 'tick',
        editable:
          (item.fieldType ?? 'tick') === 'tick' &&
          item.outcome !== 'fail' &&
          !task.locked,
      })),
      snapshotProof: jwt.sign(
        {
          type: 'offline-snapshot',
          sub: actor.id,
          taskId: Number(task.id),
          hash: this.hash(task),
          version,
        },
        jwtSecret(),
        { algorithm: 'HS256', expiresIn: '24h' },
      ),
    };
  }
  async prepare(ids: number[], actor: WorkActor) {
    this.ready(actor);
    if (
      !Array.isArray(ids) ||
      !ids.length ||
      ids.length > 50 ||
      new Set(ids).size !== ids.length ||
      ids.some((id) => !Number.isSafeInteger(id) || id < 1)
    )
      throw new BadRequestException('Chọn từ 1 đến 50 công việc không trùng');
    const version = await this.version(actor);
    const tasks: Array<ReturnType<WorkOfflineService['snapshot']>> = [];
    for (const id of ids) {
      const task = await this.work.findOne(id, actor);
      this.own(task, actor);
      tasks.push(this.snapshot(task, actor, version));
    }
    return {
      ownerId: actor.id,
      ownerName: actor.name || 'Người dùng',
      preparedAt: Date.now(),
      expiresAt: Date.now() + 86400000,
      tasks,
    };
  }
  async sync(id: number, proof: string, changes: Change[], actor: WorkActor) {
    this.ready(actor);
    if (
      !Array.isArray(changes) ||
      !changes.length ||
      changes.length > 100 ||
      new Set(changes.map((change) => change.id)).size !== changes.length ||
      changes.some(
        (change) =>
          !Number.isSafeInteger(change.id) ||
          change.id < 1 ||
          typeof change.completed !== 'boolean',
      )
    )
      throw new BadRequestException('Thay đổi checklist không hợp lệ');
    let claim: jwt.JwtPayload;
    try {
      const result = jwt.verify(proof, jwtSecret(), { algorithms: ['HS256'] });
      if (
        typeof result === 'string' ||
        result.type !== 'offline-snapshot' ||
        Number(result.sub) !== actor.id ||
        result.taskId !== id ||
        typeof result.hash !== 'string' ||
        !/^[a-f0-9]{64}$/.test(result.hash)
      )
        throw Error();
      claim = result;
    } catch {
      throw new ConflictException(
        'Bản ngoại tuyến đã hết hạn hoặc không hợp lệ; cần lấy bản mới',
      );
    }
    return this.db.transaction(async (db) => {
      await db.query("SET time_zone='+07:00'");
      await lockDependencyGraph(db);
      await this.work.task(id, actor, db, true);
      let task = await this.work.findOne(id, actor, db);
      this.own(task, actor);
      const version = await this.version(actor, db);
      if (claim.version !== version)
        throw new ConflictException(
          'Thông tin đăng nhập đã thay đổi; cần lấy bản ngoại tuyến mới',
        );
      for (const change of changes) {
        const item = task.checklist.find((item: any) => item.id === change.id);
        if (!item || item.fieldType !== 'tick' || item.outcome === 'fail')
          throw new ConflictException(
            'Mục checklist đã thay đổi hoặc cần xử lý trực tuyến',
          );
      }
      const same = changes.every(
        (change) =>
          task.checklist.find((item: any) => item.id === change.id)
            .completed === change.completed,
      );
      if((task.locked||task.status==='done')&&!same)throw new ConflictException('Công việc đã khóa hoặc hoàn thành; cần xử lý trực tuyến trước');
      if (this.hash(task) !== claim.hash) {
        if (same)
          return {
            alreadyApplied: true,
            task: this.snapshot(task, actor, version),
          };
        throw new ConflictException(
          'Công việc đã thay đổi trên máy chủ; cần kiểm tra và xử lý xung đột',
        );
      }
      if (!same)
        for (const change of [...changes].sort(
          (a, b) => Number(a.completed) - Number(b.completed),
        )) {
          const current = task.checklist.find(
            (item: any) => item.id === change.id,
          );
          if (current.completed !== change.completed)
            task = await this.work.checklist(
              id,
              change.id,
              { completed: change.completed, source: 'offline' },
              actor,
              db,
            );
        }
      return {
        alreadyApplied: same,
        task: this.snapshot(task, actor, version),
      };
    });
  }
}
