import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Put,
  Req,
  ServiceUnavailableException,
  BadRequestException,
  UseGuards,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { randomUUID } from 'node:crypto';
import { IsBoolean, IsInt, Max, Min } from 'class-validator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
const enabled = () => process.env.BACKUP_MANAGEMENT_ENABLED === 'true';
class PolicyDto {
  @IsBoolean() enabled: boolean;
  @IsInt() @Min(0) @Max(23) hourVN: number;
  @IsInt() @Min(7) @Max(365) retentionDays: number;
}
@Controller('operations/backups')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class BackupController {
  constructor(private readonly db: DataSource) {}
  private ready() {
    if (!enabled())
      throw new ServiceUnavailableException('Quản lý sao lưu chưa được bật');
  }
  @Get('capabilities') capabilities() {
    return {
      enabled: enabled(),
      workerConfigured:
        process.env.BACKUP_AUTOMATION_ENABLED === 'true' &&
        !!process.env.CAREOPS_BACKUP_DIR &&
        !!process.env.CAREOPS_BACKUP_KEY_FILE,
    };
  }
  @Get() async list() {
    this.ready();
    const [policies, jobs] = await Promise.all([
      this.db.query(
        "SELECT enabled,hourVN,retentionDays,DATE_FORMAT(nextRun,'%Y-%m-%dT%H:%i:%sZ') nextRun FROM backup_policy WHERE id=1",
      ),
      this.db.query(
        'SELECT id,kind,parentId,state,summary,errorCode,createdAt,finishedAt FROM backup_jobs ORDER BY createdAt DESC,id DESC LIMIT 100',
      ),
    ]);
    return {
      policy: policies[0],
      jobs: jobs.map((job: any) => ({
        ...job,
        summary:
          typeof job.summary === 'string'
            ? JSON.parse(job.summary)
            : job.summary,
      })),
    };
  }
  @Put('policy') async policy(@Body() dto: PolicyDto, @Req() req: any) {
    this.ready();
    if (dto.enabled && process.env.BACKUP_AUTOMATION_ENABLED !== 'true')
      throw new BadRequestException(
        'Cần cấu hình và chạy worker sao lưu trước',
      );
    const day = new Intl.DateTimeFormat('en-CA', {
      timeZone: 'Asia/Ho_Chi_Minh',
    }).format(new Date());
    const next = new Date(
      day + 'T' + String(dto.hourVN).padStart(2, '0') + ':00:00+07:00',
    );
    if (next.getTime() <= Date.now()) next.setTime(next.getTime() + 86400000);
    return this.db.transaction(async (db) => {
      await db.query(
        'UPDATE backup_policy SET enabled=?,hourVN=?,retentionDays=?,nextRun=?,updatedBy=? WHERE id=1',
        [
          dto.enabled,
          dto.hourVN,
          dto.retentionDays,
          next.toISOString().slice(0, 19).replace('T', ' '),
          req.user.id,
        ],
      );
      await db.query(
        "INSERT INTO audit_events(actorId,actorName,entityType,entityId,action,summary) VALUES(?,?,'backup_policy',1,'backup.policy.save','Cập nhật lịch sao lưu mã hóa')",
        [req.user.id, req.user.name],
      );
      return { saved: true };
    });
  }
  private async enqueue(kind: string, parentId: string | null, actor: any) {
    this.ready();
    if (process.env.BACKUP_AUTOMATION_ENABLED !== 'true')
      throw new ServiceUnavailableException(
        'Worker sao lưu chưa được cấu hình',
      );
    if (
      parentId &&
      !/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(
        parentId,
      )
    )
      throw new BadRequestException('Mã sao lưu không hợp lệ');
    return this.db.transaction(async (db) => {
      await db.query('SELECT id FROM backup_policy WHERE id=1 FOR UPDATE');
      const [waiting] = await db.query(
        "SELECT id FROM backup_jobs WHERE state IN ('queued','running') LIMIT 1",
      );
      if (waiting)
        throw new BadRequestException(
          'Đang có yêu cầu sao lưu hoặc kiểm tra; hãy chờ hoàn tất',
        );
      if (parentId) {
        const [backup] = await db.query(
          "SELECT id FROM backup_jobs WHERE id=? AND kind='backup' AND state IN ('completed','failed')",
          [parentId],
        );
        if (!backup)
          throw new BadRequestException('Bản sao lưu không còn khả dụng');
      }
      const id = randomUUID();
      await db.query(
        'INSERT INTO backup_jobs(id,kind,parentId,actorId) VALUES(?,?,?,?)',
        [id, kind, parentId, actor.id],
      );
      await db.query(
        "INSERT INTO audit_events(actorId,actorName,entityType,entityId,action,summary,afterData) VALUES(?,?,'backup_job',0,?,'Yêu cầu vận hành sao lưu',JSON_OBJECT('jobId',?))",
        [actor.id, actor.name, 'backup.' + kind, id],
      );
      return { id, state: 'queued' };
    });
  }
  @Post() create(@Req() req: any) {
    return this.enqueue('backup', null, req.user);
  }
  @Post(':id/verify') verify(@Param('id') id: string, @Req() req: any) {
    return this.enqueue('verify', id, req.user);
  }
}
