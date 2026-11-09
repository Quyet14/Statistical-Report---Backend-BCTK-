import {
  Controller,
  Get,
  Query,
  Req,
  UseGuards,
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { WorkActor, workScope } from './work-policy';
@Controller('work/search')
@UseGuards(JwtAuthGuard, RolesGuard)
export class WorkSearchController {
  constructor(private readonly db: DataSource) {}
  @Get('capabilities') capabilities() {
    return { enabled: process.env.WORK_SEARCH_ENABLED === 'true' };
  }
  @Get() async search(
    @Req() req: { user: WorkActor },
    @Query('q') raw = '',
    @Query('type') type = 'all',
    @Query('page') rawPage = '1',
  ) {
    if (
      process.env.WORK_SEARCH_ENABLED !== 'true' ||
      process.env.WORK_FOUNDATION_ENABLED !== 'true'
    )
      throw new ServiceUnavailableException('Tìm kiếm toàn cục chưa được bật');
    const q = String(raw).trim();
    if (
      q.length < 2 ||
      q.length > 100 ||
      !['all', 'tasks', 'people', 'departments', 'reports'].includes(type)
    )
      throw new BadRequestException(
        'Nhập từ 2 đến 100 ký tự và loại tìm kiếm hợp lệ',
      );
    const actor = req.user,
      page = Math.max(1, Math.min(100000, Math.trunc(Number(rawPage) || 1))),
      limit = type === 'all' ? 8 : 25,
      offset = (page - 1) * limit;
    const scope = workScope(actor);
    const groups: any[] = [];
    const query = async (
      kind: string,
      from: string,
      where: string,
      values: any[],
      fields: string,
      map: (row: any) => any,
    ) => {
      if (type !== 'all' && type !== kind) return;
      const [count] = await this.db.query(
        'SELECT COUNT(*) total ' + from + ' WHERE ' + where,
        values,
      );
      const rows = await this.db.query(
        'SELECT ' +
          fields +
          ' ' +
          from +
          ' WHERE ' +
          where +
          ' ORDER BY 1 DESC LIMIT ? OFFSET ?',
        [...values, limit, offset],
      );
      groups.push({
        type: kind,
        total: Number(count.total),
        items: rows.map(map),
      });
    };
    await query(
      'tasks',
      'FROM tasks t JOIN users u ON u.id=t.assigneeId LEFT JOIN task_operations m ON m.taskId=t.id',
      `(${scope.sql}) AND m.deletedAt IS NULL AND LOCATE(LOWER(?),LOWER(t.title))>0`,
      [...scope.values, q],
      't.id,t.title,u.name assignee',
      (row) => ({
        id: row.id,
        title: row.title,
        subtitle: row.assignee,
        href: '/workflow/tasks/' + row.id,
      }),
    );
    const personScope =
      actor.role === 'staff'
        ? 'u.id=?'
        : scope.sql.replaceAll('t.assigneeId', 'u.id');
    const personValues = actor.role === 'staff' ? [actor.id] : scope.values;
    await query(
      'people',
      'FROM users u',
      `(${personScope}) AND u.isActive=true AND LOCATE(LOWER(?),LOWER(u.name))>0`,
      [...personValues, q],
      'u.id,u.name,u.role',
      (row) => ({
        id: row.id,
        title: row.name,
        subtitle: row.role,
        href: ['admin', 'manager'].includes(actor.role)
          ? '/employees/' + row.id
          : row.id === actor.id
            ? '/account'
            : '/organization',
      }),
    );
    const all = ['admin', 'viewer'].includes(actor.role);
    if (['admin', 'manager', 'leader', 'viewer'].includes(actor.role))
      await query(
        'departments',
        'FROM departments d',
        `${all ? '1=1' : 'd.id=?'} AND LOCATE(LOWER(?),LOWER(d.name))>0`,
        all ? [q] : [actor.departmentId ?? -1, q],
        'd.id,d.name',
        (row) => ({
          id: row.id,
          title: row.name,
          subtitle: 'Khoa/phòng',
          href: ['admin', 'manager'].includes(actor.role)
            ? '/departments/' + row.id
            : '/organization',
        }),
      );
    if (actor.role === 'admin')
      await query(
        'reports',
        'FROM reports r',
        "LOCATE(LOWER(?),LOWER(CONCAT(r.periodType,' ',r.periodValue,' ',CASE WHEN r.periodType='week' THEN 'tuần' ELSE 'tháng' END)))>0",
        [q],
        'r.id,r.periodType,r.periodValue',
        (row) => ({
          id: row.id,
          title:
            'Báo cáo ' +
            (row.periodType === 'week' ? 'tuần' : 'tháng') +
            ' ' +
            row.periodValue,
          subtitle: 'Báo cáo đã lưu',
          href: '/reports',
        }),
      );
    return { query: q, page, limit, groups };
  }
}
