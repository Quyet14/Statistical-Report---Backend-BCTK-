import { ConflictException } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';

type Db = DataSource | EntityManager;
export const dependenciesEnabled = () =>
  process.env.WORK_FOUNDATION_ENABLED === 'true' &&
  process.env.TASK_DEPENDENCIES_ENABLED === 'true';

// All graph edits and task state mutations acquire this row BEFORE task locks.
// Serializing these short transactions prevents concurrent cycles and a parent
// reopening between a dependency check and a child's state update.
export async function lockDependencyGraph(db: Db) {
  if (!dependenciesEnabled()) return;
  const rows = await db.query(
    'SELECT id FROM task_dependency_mutex WHERE id=1 FOR UPDATE',
  );
  if (!rows.length)
    throw new ConflictException('Chưa khởi tạo khóa phụ thuộc công việc');
}

export async function assertDependenciesComplete(db: Db, id: number) {
  if (!dependenciesEnabled()) return;
  const rows = await db.query(
    `SELECT e.dependencyId FROM task_dependencies e
     LEFT JOIN tasks p ON p.id=e.dependencyId
     LEFT JOIN task_operations m ON m.taskId=p.id
     WHERE e.taskId=? AND (p.id IS NULL OR p.status<>'done' OR m.deletedAt IS NOT NULL
       OR (m.reviewerId IS NOT NULL AND m.approvalState<>'approved')) LIMIT 1`,
    [id],
  );
  if (rows.length)
    throw new ConflictException(
      'Cần hoàn tất và duyệt các công việc tiên quyết trước khi bắt đầu',
    );
}

export async function assertDependentsNotStarted(db: Db, id: number) {
  if (!dependenciesEnabled()) return;
  const rows = await db.query(
    `SELECT t.id FROM task_dependencies e JOIN tasks t ON t.id=e.taskId
     LEFT JOIN task_operations m ON m.taskId=t.id
     WHERE e.dependencyId=? AND m.deletedAt IS NULL
       AND (t.status<>'todo' OR t.progress>0 OR m.approvalState IN ('submitted','approved')) LIMIT 1`,
    [id],
  );
  if (rows.length)
    throw new ConflictException(
      'Việc phụ thuộc đã bắt đầu; cần đưa việc đó về chưa bắt đầu trước',
    );
}

export async function assertNoDependencyCycle(
  db: Db,
  taskId: number,
  parents: number[],
) {
  const seen = new Set<number>();
  let frontier = parents;
  while (frontier.length) {
    if (frontier.includes(taskId))
      throw new ConflictException('Liên kết này tạo vòng phụ thuộc công việc');
    frontier = frontier.filter((id) => !seen.has(id));
    if (!frontier.length) return;
    for (const id of frontier) seen.add(id);
    if (seen.size > 10000)
      throw new ConflictException(
        'Chuỗi phụ thuộc vượt giới hạn kiểm tra an toàn',
      );
    const rows = await db.query(
      `SELECT DISTINCT dependencyId FROM task_dependencies WHERE taskId IN (${frontier.map(() => '?').join(',')})`,
      frontier,
    );
    frontier = rows.map((row: any) => Number(row.dependencyId));
  }
}
