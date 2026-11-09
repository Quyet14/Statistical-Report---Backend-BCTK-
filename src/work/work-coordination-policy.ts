import { ConflictException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { dependenciesEnabled } from './task-dependencies';
type Db = DataSource | EntityManager;
export const coordinationEnabled = () =>
  dependenciesEnabled() && process.env.WORK_COORDINATION_ENABLED === 'true';
export async function assertNotReturned(db: Db, taskId: number) {
  if (!coordinationEnabled()) return;
  const [row] = await db.query(
    'SELECT returnRequestedBy FROM task_work_details WHERE taskId=?',
    [taskId],
  );
  if (row?.returnRequestedBy)
    throw new ConflictException(
      'Công việc đang yêu cầu trả lại; cần xử lý yêu cầu trước khi tiếp tục',
    );
}
export async function closeTimers(db: Db, taskId: number, userId?: number) {
  if (!coordinationEnabled()) return;
  const where = 'taskId=?' + (userId === undefined ? '' : ' AND userId=?');
  const values = userId === undefined ? [taskId] : [taskId, userId];
  await db.query(
    `INSERT INTO task_time_entries(taskId,userId,actorName,startedAt,endedAt,seconds)
    SELECT taskId,userId,actorName,startedAt,LEAST(NOW(),DATE_ADD(startedAt,INTERVAL 12 HOUR)),
    GREATEST(0,LEAST(43200,TIMESTAMPDIFF(SECOND,startedAt,NOW()))) FROM task_timers WHERE ${where}`,
    values,
  );
  await db.query('DELETE FROM task_timers WHERE ' + where, values);
}
