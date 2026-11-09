import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { isAbsolute, join, resolve } from 'node:path';
import { DataSource } from 'typeorm';
import { WorkService } from '../work/work.service';
import type { WorkActor } from '../work/work-policy';

type EvidenceRow = {
  id: number;
  taskId: number;
  uploaderId: number;
  originalName: string;
  mimeType: string;
  byteSize: number;
  storageKey: string;
  createdAt: Date;
};

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const allowedTypes = new Map([
  ['image/jpeg', { extension: 'jpg', mimeType: 'image/jpeg' }],
  ['image/png', { extension: 'png', mimeType: 'image/png' }],
  ['application/pdf', { extension: 'pdf', mimeType: 'application/pdf' }],
]);

@Injectable()
export class TaskEvidenceService {
  constructor(
    private readonly db: DataSource,
    private readonly work: WorkService,
  ) {}

  enabled() {
    const storage = process.env.TASK_EVIDENCE_STORAGE_DIR ?? '';
    return (
      process.env.TASK_EVIDENCE_ENABLED === 'true' &&
      process.env.WORK_FOUNDATION_ENABLED === 'true' &&
      isAbsolute(storage)
    );
  }

  capabilities() {
    return { enabled: this.enabled(), maxFileBytes: MAX_FILE_BYTES };
  }

  async list(taskId: number, actor: WorkActor) {
    this.requireEnabled();
    const task = await this.work.findOne(taskId, actor);
    const rows = await this.db.query(
      'SELECT id,taskId,uploaderId,originalName,mimeType,byteSize,createdAt FROM task_evidence WHERE taskId=? ORDER BY id DESC',
      [taskId],
    );
    return rows.map((row: EvidenceRow) => ({
      ...row,
      canDelete:
        actor.role === 'admin' ||
        actor.id === row.uploaderId ||
        actor.id === task.createdById,
    }));
  }

  async add(taskId: number, file: Express.Multer.File, actor: WorkActor) {
    this.requireEnabled();
    if (!file?.buffer?.length)
      throw new BadRequestException('Thiếu file minh chứng');
    if (file.buffer.length > MAX_FILE_BYTES)
      throw new BadRequestException('File tối đa 5 MB');
    const task = await this.work.findOne(taskId, actor);
    if (task.locked)
      throw new ForbiddenException(
        'Không thể thêm minh chứng khi công việc đã khóa',
      );

    const type = this.detectType(file.buffer);
    const extension = type.extension;
    const storageKey = `${randomUUID()}.${extension}`;
    const root = resolve(process.env.TASK_EVIDENCE_STORAGE_DIR!);
    const target = join(root, storageKey);
    await mkdir(root, { recursive: true, mode: 0o700 });
    await writeFile(target, file.buffer, { flag: 'wx', mode: 0o600 });

    try {
      const saved = await this.db.transaction(async (manager) => {
        const result = await manager.query(
          'INSERT INTO task_evidence(taskId,uploaderId,originalName,mimeType,byteSize,storageKey) VALUES(?,?,?,?,?,?)',
          [
            taskId,
            actor.id,
            this.safeName(file.originalname),
            type.mimeType,
            file.buffer.length,
            storageKey,
          ],
        );
        await manager.query(
          "INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,afterData) SELECT ?,?,u.departmentId,'task',?,'evidence.add','Minh chứng công việc',JSON_OBJECT('evidenceId',?) FROM tasks t LEFT JOIN users u ON u.id=t.assigneeId WHERE t.id=?",
          [
            actor.id,
            actor.name ?? `Tài khoản ${actor.id}`,
            taskId,
            Number(result.insertId),
            taskId,
          ],
        );
        return Number(result.insertId);
      });
      return {
        id: saved,
        taskId,
        uploaderId: actor.id,
        originalName: this.safeName(file.originalname),
        mimeType: type.mimeType,
        byteSize: file.buffer.length,
      };
    } catch (error) {
      await unlink(target);
      throw error;
    }
  }

  async download(taskId: number, evidenceId: number, actor: WorkActor) {
    this.requireEnabled();
    await this.work.findOne(taskId, actor);
    const rows = await this.db.query(
      'SELECT * FROM task_evidence WHERE id=? AND taskId=?',
      [evidenceId, taskId],
    );
    const row = rows[0] as EvidenceRow | undefined;
    if (!row) throw new NotFoundException('Không tìm thấy file minh chứng');
    const root = resolve(process.env.TASK_EVIDENCE_STORAGE_DIR!);
    const target = resolve(root, row.storageKey);
    if (!target.startsWith(`${root}\\`) && !target.startsWith(`${root}/`))
      throw new NotFoundException('Không tìm thấy file minh chứng');
    return {
      stream: createReadStream(target),
      filename: row.originalName,
      mimeType: row.mimeType,
    };
  }

  async remove(taskId: number, evidenceId: number, actor: WorkActor) {
    this.requireEnabled();
    const task = await this.work.findOne(taskId, actor);
    const rows = await this.db.query(
      'SELECT * FROM task_evidence WHERE id=? AND taskId=?',
      [evidenceId, taskId],
    );
    const row = rows[0] as EvidenceRow | undefined;
    if (!row) throw new NotFoundException('Không tìm thấy file minh chứng');
    if (
      actor.role !== 'admin' &&
      actor.id !== row.uploaderId &&
      actor.id !== task.createdById
    )
      throw new ForbiddenException('Không được xóa minh chứng này');
    if (task.locked)
      throw new ForbiddenException(
        'Không thể xóa minh chứng khi công việc đã khóa',
      );

    const root = resolve(process.env.TASK_EVIDENCE_STORAGE_DIR!);
    const target = resolve(root, row.storageKey);
    if (!target.startsWith(`${root}\\`) && !target.startsWith(`${root}/`))
      throw new NotFoundException('Không tìm thấy file minh chứng');
    const contents = await readFile(target);
    await unlink(target);
    try {
      await this.db.transaction(async (manager) => {
        await manager.query('DELETE FROM task_evidence WHERE id=?', [
          evidenceId,
        ]);
        await manager.query(
          "INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,afterData) SELECT ?,?,u.departmentId,'task',?,'evidence.delete','Minh chứng công việc',JSON_OBJECT('evidenceId',?) FROM tasks t LEFT JOIN users u ON u.id=t.assigneeId WHERE t.id=?",
          [
            actor.id,
            actor.name ?? `Tài khoản ${actor.id}`,
            taskId,
            evidenceId,
            taskId,
          ],
        );
      });
    } catch (error) {
      try {
        await writeFile(target, contents, { flag: 'wx', mode: 0o600 });
      } catch (restoreError) {
        throw new AggregateError(
          [error, restoreError],
          'Database rollback succeeded but the evidence file could not be restored',
        );
      }
      throw error;
    }
    return { deleted: true };
  }

  private requireEnabled() {
    if (!this.enabled())
      throw new ServiceUnavailableException(
        'Minh chứng chưa được bật hoặc chưa cấu hình vùng lưu trữ riêng',
      );
  }

  private detectType(buffer: Buffer) {
    const type =
      buffer.length >= 8 &&
      buffer
        .subarray(0, 8)
        .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
        ? 'image/png'
        : buffer.length >= 3 &&
            buffer[0] === 0xff &&
            buffer[1] === 0xd8 &&
            buffer[2] === 0xff
          ? 'image/jpeg'
          : buffer.subarray(0, 5).toString('ascii') === '%PDF-'
            ? 'application/pdf'
            : '';
    const detected = allowedTypes.get(type);
    if (!detected)
      throw new BadRequestException('Chỉ nhận ảnh JPEG/PNG hoặc PDF');
    return detected;
  }

  private safeName(value: string) {
    const name = value
      .replace(/[\\/\u0000-\u001f\u007f]/g, '_')
      .trim()
      .slice(0, 180);
    return name || 'evidence';
  }
}
