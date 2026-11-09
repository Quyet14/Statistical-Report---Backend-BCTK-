import { KpiPolicyService } from './kpi-policy.service';
import {
  ForbiddenException,
  Injectable,
  Optional,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, In, Repository } from 'typeorm';
import { periodBounds } from '../reports/report-period';
import { vietnamDay } from '../work/work-policy';
const dateKey = (value: unknown) =>
  value instanceof Date ? vietnamDay(value) : String(value).slice(0, 10);
import { KpiScoreEntity } from './entities/kpi-score.entity';
import { UserEntity } from '../users/entities/user.entity';
import { TaskEntity } from '../tasks/entities/task.entity';
import type { AuthenticatedUser } from '../common/guards/jwt-auth.guard';

@Injectable()
export class KpiService {
  constructor(
    @InjectRepository(KpiScoreEntity)
    private readonly scoresRepository: Repository<KpiScoreEntity>,
    @InjectRepository(UserEntity)
    private readonly usersRepository: Repository<UserEntity>,
    @InjectRepository(TaskEntity)
    private readonly tasksRepository: Repository<TaskEntity>,
    @Optional() private readonly policies?: KpiPolicyService,
  ) {}

  private async periodTasks(
    ids: number[],
    period: 'week' | 'month' | 'quarter' | 'year',
    date: string,
  ) {
    const bounds = periodBounds(period, date);
    if (!ids.length) return [];
    const rows: Array<TaskEntity & { completedDay?: string }> =
      process.env.WORK_FOUNDATION_ENABLED === 'true'
        ? await this.tasksRepository.query(
            "SELECT t.*,DATE_FORMAT(m.completedAt,'%Y-%m-%d') completedDay FROM tasks t LEFT JOIN task_operations m ON m.taskId=t.id WHERE t.assigneeId IN (" +
              ids.map(() => '?').join(',') +
              ') AND t.dueDate>=? AND t.dueDate<=? AND m.deletedAt IS NULL',
            [...ids, bounds.start, bounds.end],
          )
        : await this.tasksRepository.find({
            where: {
              assigneeId: In(ids),
              dueDate: Between(bounds.start, bounds.end),
            },
          });
    return rows.map((task) => ({
      ...task,
      dueDate: dateKey(task.dueDate),
    }));
  }
  private counts(tasks: Array<TaskEntity & { completedDay?: string }>) {
    const completed = tasks.filter((task) => task.status === 'done');
    const today = vietnamDay();
    return {
      totalCount: tasks.length,
      completedCount: completed.length,
      lateCount: tasks.filter((task) =>
        task.status === 'done'
          ? task.completedDay && task.completedDay > String(task.dueDate)
          : String(task.dueDate) < today,
      ).length,
      onTimeCount: completed.filter(
        (task) =>
          task.completedDay && task.completedDay <= String(task.dueDate),
      ).length,
      completionDateUnknown: completed.filter((task) => !task.completedDay)
        .length,
      score: tasks.length ? (completed.length * 100) / tasks.length : 0,
    };
  }
  async getUserKpi(
    userId: number,
    periodType: 'week' | 'month' | 'quarter' | 'year',
    viewer: AuthenticatedUser,
    date = vietnamDay(),
  ) {
    const user = await this.usersRepository.findOneBy({ id: userId });
    if (!user) throw new NotFoundException('Không tìm thấy nhân sự');
    const leaderVisible =
      viewer.role === 'leader'
        ? await this.usersRepository.query(
            'SELECT u.id FROM users u JOIN organization_members om ON om.userId=u.id JOIN organization_teams og ON og.id=om.teamId WHERE u.id=? AND og.leaderId=? AND og.active=true AND og.departmentId=u.departmentId AND u.departmentId=?',
            [userId, viewer.id, viewer.departmentId ?? -1],
          )
        : [];
    const allowed =
      ['admin', 'viewer'].includes(viewer.role) ||
      (viewer.role === 'manager' &&
        viewer.departmentId != null &&
        user.departmentId != null &&
        Number(viewer.departmentId) === Number(user.departmentId)) ||
      (['staff', 'leader'].includes(viewer.role) && viewer.id === userId) ||
      leaderVisible.length > 0;
    if (!allowed)
      throw new ForbiddenException(
        'Bạn không có quyền xem KPI của nhân sự này',
      );
    const tasks = await this.periodTasks([userId], periodType, date);
    return {
      userId,
      periodType,
      ...periodBounds(periodType, date),
      ...this.counts(tasks),
      ...(this.policies
        ? this.policies.score(
            tasks,
            user,
            await this.policies.load([userId], periodType, date),
          )
        : {}),
    };
  }

  async getRanking(
    periodType: 'week' | 'month' | 'quarter' | 'year',
    viewer: AuthenticatedUser,
    date = vietnamDay(),
  ) {
    const bounds = periodBounds(periodType, date);
    const isAdmin = ['admin', 'viewer'].includes(viewer.role);
    if (!isAdmin && !['manager', 'leader'].includes(viewer.role))
      throw new ForbiddenException('Bạn không có quyền xem bảng xếp hạng KPI');
    if (!isAdmin && viewer.departmentId == null) return [];
    const users: UserEntity[] =
      viewer.role === 'leader'
        ? await this.usersRepository.query(
            'SELECT DISTINCT u.id,u.name,u.departmentId FROM users u WHERE u.departmentId=? AND (u.id=? OR EXISTS(SELECT 1 FROM organization_members om JOIN organization_teams og ON og.id=om.teamId WHERE om.userId=u.id AND og.leaderId=? AND og.departmentId=u.departmentId AND og.active=true))',
            [viewer.departmentId ?? -1, viewer.id, viewer.id],
          )
        : await this.usersRepository.find({
            where: isAdmin ? {} : { departmentId: viewer.departmentId! },
          });
    if (!users.length) return [];
    const usersById = new Map(users.map((user) => [user.id, user]));
    const tasks = await this.periodTasks(
      users.map((user) => user.id),
      periodType,
      date,
    );
    const grouped = new Map<
      number,
      (TaskEntity & { completedDay?: string })[]
    >();
    for (const task of tasks) {
      if (task.assigneeId == null || !usersById.has(task.assigneeId)) continue;
      grouped.set(task.assigneeId, [
        ...(grouped.get(task.assigneeId) ?? []),
        task,
      ]);
    }
    const settings = await this.policies?.load(
      users.map((user) => user.id),
      periodType,
      date,
    );
    for (const snapshot of settings?.snapshots ?? [])
      if (usersById.has(snapshot.userId) && !grouped.has(snapshot.userId))
        grouped.set(snapshot.userId, []);
    return [...grouped.entries()]
      .map(([userId, userTasks]) => ({
        userId,
        name: usersById.get(userId)!.name,
        departmentId: usersById.get(userId)!.departmentId ?? null,
        ...this.counts(userTasks),
        ...(this.policies && settings
          ? this.policies.score(userTasks, usersById.get(userId)!, settings)
          : {}),
        ...bounds,
        periodType,
      }))
      .sort(
        (left, right) =>
          right.score - left.score || left.name.localeCompare(right.name),
      );
  }
}
