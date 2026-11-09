import { collaborationEnabled } from '../work/work-collaboration-policy';
import { assertNotReturned } from '../work/work-coordination-policy';
import { assertDependentsNotStarted, lockDependencyGraph } from '../work/task-dependencies';
import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { DataSource, EntityManager } from 'typeorm';
import type { AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import { assertOperationalText } from '../common/patient-data-policy';
import { WorkService } from '../work/work.service';
import { nextOccurrence, validDay } from '../work/work-policy';
import {
  CreateDepartmentRequestDto,
  CreateIncidentDto,
  CreateInspectionDto,
  EquipmentDto,
  EquipmentMaintenanceDto,
  IncidentStatusDto,
  RequestStatusDto,
} from './hospital-operations.dto';

type Actor = AuthenticatedUser;
type Db = DataSource | EntityManager;
type ListQuery = {
  page?: string | number;
  limit?: string | number;
  status?: string;
  search?: string;
};

const decode = (value: unknown) =>
  typeof value === 'string' ? JSON.parse(value) : value;

@Injectable()
export class HospitalOperationsService {
  constructor(
    private readonly db: DataSource,
    private readonly work: WorkService,
  ) {}

  capabilities() {
    return { enabled: process.env.HOSPITAL_OPERATIONS_ENABLED === 'true' };
  }

  private ready() {
    if (!this.capabilities().enabled)
      throw new ServiceUnavailableException(
        'Nghiệp vụ bệnh viện chưa được bật sau khi cập nhật schema',
      );
  }

  private requireDepartment(actor: Actor) {
    if (actor.role !== 'admin' && actor.departmentId == null)
      throw new ForbiddenException('Tài khoản chưa được gán khoa/phòng');
    return actor.departmentId;
  }

  private async activeUser(id: number, departmentId: number, db: Db) {
    const [user] = await db.query(
      'SELECT id,departmentId,isActive,role FROM users WHERE id=?',
      [id],
    );
    if (
      !user ||
      !user.isActive ||
      !['staff', 'leader', 'manager'].includes(user.role) ||
      Number(user.departmentId) !== Number(departmentId)
    )
      throw new BadRequestException(
        'Người nhận phải đang hoạt động và thuộc khoa/phòng đích',
      );
    return user;
  }

  private async audit(
    db: Db,
    actor: Actor,
    departmentId: number,
    entityType: string,
    entityId: number,
    action: string,
    summary: string,
  ) {
    await db.query(
      'INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary) VALUES(?,?,?,?,?,?,?)',
      [
        actor.id,
        actor.name,
        departmentId,
        entityType,
        entityId,
        action,
        summary.slice(0, 255),
      ],
    );
  }

  private pageQuery(query: ListQuery) {
    const page = Math.max(
      1,
      Math.min(100000, Math.floor(Number(query.page) || 1)),
    );
    const limit = Math.max(
      1,
      Math.min(100, Math.floor(Number(query.limit) || 25)),
    );
    return { page, limit, offset: (page - 1) * limit };
  }

  async departments() {
    this.ready();
    return this.db.query('SELECT id,name FROM departments ORDER BY name');
  }

  async recipients(actor: Actor, departmentId: number) {
    this.ready();
    if (actor.role === 'viewer')
      throw new ForbiddenException(
        'Tài khoản chỉ xem không lấy danh sách người nhận',
      );
    if (!Number.isInteger(departmentId) || departmentId < 1)
      throw new BadRequestException('Khoa/phòng không hợp lệ');
    const [department] = await this.db.query(
      'SELECT id FROM departments WHERE id=?',
      [departmentId],
    );
    if (!department) throw new NotFoundException('Không tìm thấy khoa/phòng');
    return this.db.query(
      "SELECT id,name,role,departmentId FROM users WHERE departmentId=? AND isActive=true AND role NOT IN ('admin','viewer') ORDER BY name",
      [departmentId],
    );
  }

  async requests(actor: Actor, query: ListQuery = {}) {
    this.ready();
    const { page, limit, offset } = this.pageQuery(query);
    const values: unknown[] = [];
    let where: string;
    if (actor.role === 'admin' || actor.role === 'viewer') {
      where = '1=1';
    } else if (actor.role === 'manager') {
      const departmentId = this.requireDepartment(actor);
      where = '(r.sourceDepartmentId=? OR r.targetDepartmentId=?)';
      values.push(departmentId, departmentId);
    } else if (actor.role === 'leader') {
      this.requireDepartment(actor);
      where =
        '(r.requesterId=? OR r.assigneeId=? OR EXISTS(SELECT 1 FROM organization_members om JOIN organization_teams ot ON ot.id=om.teamId WHERE om.userId IN (r.requesterId,r.assigneeId) AND ot.leaderId=? AND ot.departmentId=? AND EXISTS(SELECT 1 FROM users currentMember WHERE currentMember.id=om.userId AND currentMember.departmentId=ot.departmentId) AND ot.active=true))';
      values.push(actor.id, actor.id, actor.id, actor.departmentId);
    } else {
      where = '(r.requesterId=? OR r.assigneeId=?)';
      values.push(actor.id, actor.id);
    }
    if (typeof query.status === 'string') {
      where += ' AND r.status=?';
      values.push(query.status);
    }
    if (typeof query.search === 'string' && query.search.trim()) {
      where += ' AND (r.title LIKE ? OR r.description LIKE ?)';
      const search = `%${query.search.trim().slice(0, 100)}%`;
      values.push(search, search);
    }
    const from =
      ' FROM department_requests r JOIN departments sd ON sd.id=r.sourceDepartmentId JOIN departments td ON td.id=r.targetDepartmentId JOIN users requester ON requester.id=r.requesterId JOIN users assignee ON assignee.id=r.assigneeId WHERE ' +
      where;
    const [count] = await this.db.query('SELECT COUNT(*) total' + from, values);
    const items = await this.db.query(
      'SELECT r.*,sd.name sourceDepartmentName,td.name targetDepartmentName,requester.name requesterName,assignee.name assigneeName' +
        from +
        ' ORDER BY r.createdAt DESC,r.id DESC LIMIT ? OFFSET ?',
      [...values, limit, offset],
    );
    return { items, total: Number(count.total), page, limit };
  }

  async createRequest(actor: Actor, dto: CreateDepartmentRequestDto) {
    this.ready();
    if (!['admin', 'manager', 'leader', 'staff'].includes(actor.role))
      throw new ForbiddenException('Không được tạo yêu cầu liên khoa');
    const sourceDepartmentId = Number(
      actor.role === 'admin'
        ? (dto.sourceDepartmentId ?? actor.departmentId)
        : this.requireDepartment(actor),
    );
    if (
      !Number.isInteger(sourceDepartmentId) ||
      Number(sourceDepartmentId) <= 0
    )
      throw new BadRequestException(
        'Cần chọn tài khoản thuộc khoa/phòng gửi yêu cầu',
      );
    const targetDepartmentId = Number(dto.targetDepartmentId);
    if (
      !Number.isInteger(targetDepartmentId) ||
      targetDepartmentId <= 0 ||
      targetDepartmentId === sourceDepartmentId
    )
      throw new BadRequestException('Khoa/phòng nhận yêu cầu không hợp lệ');
    const dueDate = validDay(dto.dueDate);
    const title = String(dto.title ?? '').trim();
    if (!title || title.length > 255)
      throw new BadRequestException('Tiêu đề không hợp lệ');
    const description = String(dto.description ?? '')
      .trim()
      .slice(0, 4000);
    assertOperationalText(title, description);
    const priority = ['low', 'medium', 'high'].includes(String(dto.priority))
      ? String(dto.priority)
      : 'medium';

    return this.db.transaction(async (manager) => {
      const requestDepartments = await manager.query(
        'SELECT id FROM departments WHERE id IN (?,?)',
        [sourceDepartmentId, targetDepartmentId],
      );
      if (requestDepartments.length !== 2)
        throw new BadRequestException('Không tìm thấy khoa/phòng');
      await this.activeUser(
        Number(dto.assigneeId),
        targetDepartmentId,
        manager,
      );
      const result = await manager.query(
        "INSERT INTO department_requests(sourceDepartmentId,targetDepartmentId,requesterId,assigneeId,title,description,dueDate,priority,status) VALUES(?,?,?,?,?,?,?,?,'pending')",
        [
          sourceDepartmentId,
          targetDepartmentId,
          actor.id,
          Number(dto.assigneeId),
          title,
          description || null,
          dueDate,
          priority,
        ],
      );
      const id = Number(result.insertId);
      await this.audit(
        manager,
        actor,
        sourceDepartmentId,
        'department_request',
        id,
        'request.create',
        title,
      );
      return this.requestById(manager, id);
    });
  }

  private async requestById(db: Db, id: number) {
    const [request] = await db.query(
      'SELECT r.*,sd.name sourceDepartmentName,td.name targetDepartmentName,requester.name requesterName,assignee.name assigneeName FROM department_requests r JOIN departments sd ON sd.id=r.sourceDepartmentId JOIN departments td ON td.id=r.targetDepartmentId JOIN users requester ON requester.id=r.requesterId JOIN users assignee ON assignee.id=r.assigneeId WHERE r.id=?',
      [id],
    );
    return request;
  }

  async updateRequest(actor: Actor, id: number, dto: RequestStatusDto) {
    this.ready();
    return this.db.transaction(async (manager) => {
      const [request] = await manager.query(
        'SELECT * FROM department_requests WHERE id=? FOR UPDATE',
        [id],
      );
      if (!request) throw new NotFoundException('Không tìm thấy yêu cầu');
      const targetManager =
        actor.role === 'manager' &&
        Number(actor.departmentId) === Number(request.targetDepartmentId);
      const sourceManager =
        actor.role === 'manager' &&
        Number(actor.departmentId) === Number(request.sourceDepartmentId);
      const assigned = Number(request.assigneeId) === actor.id;
      const requester = Number(request.requesterId) === actor.id;
      const status = String(dto.status);
      const allowedTransition: Record<string, string[]> = {
        pending: ['accepted', 'rejected', 'cancelled'],
        accepted: ['in_progress', 'cancelled'],
        in_progress: ['completed', 'cancelled'],
        completed: [],
        rejected: [],
        cancelled: [],
      };
      if (!allowedTransition[request.status]?.includes(status))
        throw new BadRequestException('Chuyển trạng thái không hợp lệ');
      const statusNote = String(dto.note ?? '')
        .trim()
        .slice(0, 1000);
      assertOperationalText(statusNote);
      const canManageTarget =
        actor.role === 'admin' || targetManager || assigned;
      const canCancel =
        status === 'cancelled' &&
        (actor.role === 'admin' ||
          requester ||
          assigned ||
          sourceManager ||
          targetManager);
      if (!canManageTarget && !canCancel)
        throw new ForbiddenException('Không được cập nhật yêu cầu này');
      if (
        ['accepted', 'in_progress', 'completed'].includes(status) &&
        !canManageTarget
      )
        throw new ForbiddenException(
          'Chỉ người nhận hoặc quản lý khoa nhận được cập nhật',
        );
      await manager.query(
        'UPDATE department_requests SET status=?,statusNote=?,updatedAt=NOW(),closedAt=? WHERE id=?',
        [
          status,
          statusNote || null,
          ['completed', 'rejected', 'cancelled'].includes(status)
            ? new Date()
            : null,
          id,
        ],
      );
      await this.audit(
        manager,
        actor,
        Number(request.targetDepartmentId),
        'department_request',
        id,
        'request.' + status,
        request.title,
      );
      return this.requestById(manager, id);
    });
  }

  async incidents(actor: Actor, query: ListQuery = {}) {
    this.ready();
    const { page, limit, offset } = this.pageQuery(query);
    const values: unknown[] = [];
    let where: string;
    if (actor.role === 'admin' || actor.role === 'viewer') {
      where = '1=1';
    } else if (actor.role === 'manager') {
      where = 'i.departmentId=?';
      values.push(this.requireDepartment(actor));
    } else if (actor.role === 'leader') {
      const departmentId = this.requireDepartment(actor);
      where =
        'i.departmentId=? AND (i.reporterId=? OR i.assigneeId=? OR EXISTS(SELECT 1 FROM organization_members om JOIN organization_teams ot ON ot.id=om.teamId WHERE om.userId IN (i.reporterId,i.assigneeId) AND ot.leaderId=? AND ot.departmentId=i.departmentId AND ot.active=true))';
      values.push(departmentId, actor.id, actor.id, actor.id);
    } else {
      where = '(i.reporterId=? OR i.assigneeId=?)';
      values.push(actor.id, actor.id);
    }
    if (typeof query.status === 'string') {
      where += ' AND i.status=?';
      values.push(query.status);
    }
    const from =
      ' FROM incident_reports i JOIN users reporter ON reporter.id=i.reporterId JOIN users assignee ON assignee.id=i.assigneeId JOIN departments d ON d.id=i.departmentId WHERE ' +
      where;
    const [count] = await this.db.query('SELECT COUNT(*) total' + from, values);
    const items = await this.db.query(
      'SELECT i.*,reporter.name reporterName,assignee.name assigneeName,d.name departmentName' +
        from +
        ' ORDER BY i.createdAt DESC,i.id DESC LIMIT ? OFFSET ?',
      [...values, limit, offset],
    );
    return { items, total: Number(count.total), page, limit };
  }

  async createIncident(actor: Actor, dto: CreateIncidentDto) {
    this.ready();
    const title = String(dto.title ?? '').trim();
    if (!title || title.length > 255)
      throw new BadRequestException('Tiêu đề sự cố không hợp lệ');
    const description = String(dto.description ?? '').trim();
    if (description.length < 3 || description.length > 4000)
      throw new BadRequestException(
        'Cần ghi nguyên nhân sự cố từ 3 đến 4000 ký tự',
      );
    assertOperationalText(title, description);
    const severity = String(dto.severity);
    if (!['low', 'medium', 'high', 'critical'].includes(severity))
      throw new BadRequestException('Mức độ sự cố không hợp lệ');
    const dueDate = validDay(dto.dueDate);
    return this.db.transaction(async (manager) => {
      const task = await this.work.task(
        Number(dto.taskId),
        actor,
        manager,
        true,
      );
      await assertNotReturned(manager, Number(dto.taskId));
      if (task.status === 'done')
        await assertDependentsNotStarted(manager, Number(dto.taskId));
      if (task.locked || ['submitted', 'approved'].includes(task.approvalState))
        throw new BadRequestException(
          'Checklist đã khóa; cần người duyệt mở lại trước khi báo sự cố',
        );
      const [item] = await manager.query(
        'SELECT id,title,outcome FROM task_checklist_items WHERE id=? AND taskId=? FOR UPDATE',
        [dto.checklistItemId, dto.taskId],
      );
      if (!item) throw new NotFoundException('Không tìm thấy mục checklist');
      if (item.outcome === 'fail')
        throw new ConflictException('Mục checklist này đã có phiếu sự cố');
      const departmentId = Number(task.departmentId);
      if (!Number.isInteger(departmentId) || departmentId <= 0)
        throw new BadRequestException(
          'Công việc cần thuộc khoa/phòng để ghi nhận sự cố',
        );
      await this.activeUser(Number(dto.assigneeId), departmentId, manager);
      const result = await manager.query(
        "INSERT INTO incident_reports(taskId,checklistItemId,departmentId,reporterId,assigneeId,title,description,severity,dueDate,status) VALUES(?,?,?,?,?,?,?,?,?,'open')",
        [
          dto.taskId,
          dto.checklistItemId,
          departmentId,
          actor.id,
          Number(dto.assigneeId),
          title,
          description || null,
          severity,
          dueDate,
        ],
      );
      const id = Number(result.insertId);
      await manager.query(
        "UPDATE task_checklist_items SET outcome='fail',completed=false,completedAt=NULL WHERE id=? AND taskId=?",
        [dto.checklistItemId, dto.taskId],
      );
      const [progressRow] = await manager.query(
        'SELECT COUNT(*) total,SUM(completed=true) completed FROM task_checklist_items WHERE taskId=?',
        [dto.taskId],
      );
      const progress = Number(progressRow.total)
        ? Math.round(
            (Number(progressRow.completed) * 100) / Number(progressRow.total),
          )
        : 0;
      await manager.query('UPDATE tasks SET progress=?,status=? WHERE id=?', [
        progress,
        progress || task.status === 'doing' || task.status === 'done' ? 'doing' : 'todo',
        dto.taskId,
      ]);
      await manager.query('UPDATE task_operations SET completedAt=NULL WHERE taskId=?',[dto.taskId]);
      await this.audit(
        manager,
        actor,
        departmentId,
        'incident',
        id,
        'incident.create',
        title,
      );
      return this.incidentById(manager, id);
    });
  }

  private async incidentById(db: Db, id: number) {
    const [incident] = await db.query(
      'SELECT i.*,reporter.name reporterName,assignee.name assigneeName,d.name departmentName FROM incident_reports i JOIN users reporter ON reporter.id=i.reporterId JOIN users assignee ON assignee.id=i.assigneeId JOIN departments d ON d.id=i.departmentId WHERE i.id=?',
      [id],
    );
    return incident;
  }

  async updateIncident(actor: Actor, id: number, dto: IncidentStatusDto) {
    this.ready();
    return this.db.transaction(async (manager) => {
      await lockDependencyGraph(manager);
      const [incident] = await manager.query(
        'SELECT * FROM incident_reports WHERE id=? FOR UPDATE',
        [id],
      );
      if (!incident) throw new NotFoundException('Không tìm thấy phiếu sự cố');
      const status = String(dto.status);
      const next: Record<string, string[]> = {
        open: ['in_progress'],
        in_progress: ['resolved'],
        resolved: ['closed', 'in_progress'],
        closed: [],
      };
      if (!next[incident.status]?.includes(status))
        throw new BadRequestException('Chuyển trạng thái sự cố không hợp lệ');
      const departmentManager =
        actor.role === 'manager' &&
        Number(actor.departmentId) === Number(incident.departmentId);
      const allowed =
        actor.role === 'admin' ||
        departmentManager ||
        (Number(incident.assigneeId) === actor.id && Number(actor.departmentId) === Number(incident.departmentId) && actor.role !== 'viewer');
      if (!allowed)
        throw new ForbiddenException('Không được cập nhật phiếu này');
      if (status === 'closed' && actor.role !== 'admin' && !departmentManager)
        throw new ForbiddenException(
          'Chỉ quản lý khoa hoặc admin được đóng phiếu',
        );
      if (
        status === 'resolved' &&
        String(dto.resolutionNote ?? '').trim().length < 3
      )
        throw new BadRequestException('Cần ghi cách xử lý trước khi xác nhận');
      const resolutionNote = String(dto.resolutionNote ?? incident.resolutionNote ?? '')
        .trim()
        .slice(0, 1000);
      assertOperationalText(resolutionNote);
      if (status === 'closed') {
        const task = await this.work.task(Number(incident.taskId), actor, manager, true);
        if (task.locked || task.status === 'done')
          throw new ConflictException('Cần mở lại công việc trước khi đóng phiếu sự cố');
        // Closing a resolved incident allows a fresh check; it never marks it done.
        await manager.query(
          "UPDATE task_checklist_items SET outcome='pending',completed=false,completedAt=NULL" +
          (collaborationEnabled() ? ',numberValue=NULL,signedById=NULL,signedAt=NULL' : '') +
          ' WHERE id=? AND taskId=? AND outcome=\'fail\'',
          [incident.checklistItemId, incident.taskId],
        );
      }
      await manager.query(
        "UPDATE incident_reports SET status=?,resolutionNote=?,updatedAt=NOW(),resolvedAt=CASE WHEN ?='resolved' THEN NOW() WHEN ?='in_progress' THEN NULL ELSE resolvedAt END,closedAt=CASE WHEN ?='closed' THEN NOW() ELSE NULL END WHERE id=?",
        [status, resolutionNote || null, status, status, status, id],
      );
      await this.audit(
        manager,
        actor,
        Number(incident.departmentId),
        'incident',
        id,
        'incident.' + status,
        incident.title,
      );
      return this.incidentById(manager, id);
    });
  }

  async equipment(actor: Actor, query: ListQuery = {}) {
    this.ready();
    const { page, limit, offset } = this.pageQuery(query);
    const values: unknown[] = [];
    let where = '1=1';
    if (
      actor.role === 'manager' ||
      actor.role === 'leader' ||
      actor.role === 'staff'
    ) {
      where = 'e.departmentId=?';
      values.push(this.requireDepartment(actor));
    }
    if (actor.role === 'leader') {
      where +=
        ' AND (e.assigneeId=? OR EXISTS(SELECT 1 FROM organization_members om JOIN organization_teams ot ON ot.id=om.teamId WHERE om.userId=e.assigneeId AND ot.leaderId=? AND ot.departmentId=e.departmentId AND ot.active=true))';
      values.push(actor.id, actor.id);
    }
    if (actor.role === 'staff') {
      where += ' AND e.assigneeId=?';
      values.push(actor.id);
    }
    if (typeof query.search === 'string' && query.search.trim()) {
      where += ' AND (e.name LIKE ? OR e.assetCode LIKE ?)';
      const search = `%${query.search.trim().slice(0, 100)}%`;
      values.push(search, search);
    }
    const [count] = await this.db.query(
      'SELECT COUNT(*) total FROM equipment_assets e WHERE ' + where,
      values,
    );
    const items = await this.db.query(
      'SELECT e.*,d.name departmentName,u.name assigneeName FROM equipment_assets e JOIN departments d ON d.id=e.departmentId JOIN users u ON u.id=e.assigneeId WHERE ' +
        where +
        ' ORDER BY e.nextInspectionDate,e.name LIMIT ? OFFSET ?',
      [...values, limit, offset],
    );
    return {
      items: items.map((item: any) => ({
        ...item,
        checklist: decode(item.checklist),
        active: !!item.active,
      })),
      total: Number(count.total),
      page,
      limit,
    };
  }

  async saveEquipment(actor: Actor, id: number | undefined, dto: EquipmentDto) {
    this.ready();
    if (!['admin', 'manager'].includes(actor.role))
      throw new ForbiddenException(
        'Chỉ admin hoặc trưởng khoa được quản lý thiết bị',
      );
    const departmentId = Number(dto.departmentId);
    if (
      !Number.isInteger(departmentId) ||
      departmentId <= 0 ||
      (actor.role === 'manager' && departmentId !== Number(actor.departmentId))
    )
      throw new ForbiddenException('Thiết bị ngoài phạm vi khoa/phòng');
    const assetCode = String(dto.assetCode ?? '').trim();
    const name = String(dto.name ?? '').trim();
    const checklist = Array.isArray(dto.checklist)
      ? dto.checklist.map((item) => String(item).trim())
      : [];
    if (
      !assetCode ||
      assetCode.length > 80 ||
      !name ||
      name.length > 255 ||
      !checklist.length ||
      checklist.length > 100 ||
      checklist.some((item) => !item || item.length > 255)
    )
      throw new BadRequestException(
        'Thông tin thiết bị/checklist không hợp lệ',
      );
    assertOperationalText(
      name,
      assetCode,
      String(dto.location ?? ''),
      ...checklist,
    );
    const inspectionCadence = String(dto.inspectionCadence);
    const maintenanceCadence = String(dto.maintenanceCadence ?? 'none');
    if (!['daily', 'weekly', 'monthly'].includes(inspectionCadence))
      throw new BadRequestException('Chu kỳ kiểm tra không hợp lệ');
    if (!['none', 'daily', 'weekly', 'monthly'].includes(maintenanceCadence))
      throw new BadRequestException('Chu kỳ bảo trì không hợp lệ');
    const nextInspectionDate = validDay(dto.nextInspectionDate);
    const nextMaintenanceDate =
      maintenanceCadence === 'none' || !dto.nextMaintenanceDate
        ? null
        : validDay(dto.nextMaintenanceDate);

    return this.db.transaction(async (manager) => {
      await this.activeUser(Number(dto.assigneeId), departmentId, manager);
      const [existing] = id
        ? await manager.query(
            'SELECT * FROM equipment_assets WHERE id=? FOR UPDATE',
            [id],
          )
        : [];
      if (
        id &&
        (!existing ||
          (actor.role === 'manager' &&
            Number(existing.departmentId) !== departmentId))
      )
        throw new NotFoundException('Không tìm thấy thiết bị');
      const qrCode = existing?.qrCode ?? randomUUID();
      try {
        if (id) {
          await manager.query(
            'UPDATE equipment_assets SET departmentId=?,assigneeId=?,assetCode=?,name=?,location=?,checklist=?,inspectionCadence=?,nextInspectionDate=?,maintenanceCadence=?,nextMaintenanceDate=?,active=?,updatedAt=NOW() WHERE id=?',
            [
              departmentId,
              Number(dto.assigneeId),
              assetCode,
              name,
              String(dto.location ?? '')
                .trim()
                .slice(0, 255) || null,
              JSON.stringify(checklist),
              inspectionCadence,
              nextInspectionDate,
              maintenanceCadence,
              nextMaintenanceDate,
              dto.active !== false,
              id,
            ],
          );
        } else {
          const result = await manager.query(
            'INSERT INTO equipment_assets(departmentId,assigneeId,assetCode,name,location,qrCode,checklist,inspectionCadence,nextInspectionDate,maintenanceCadence,nextMaintenanceDate,active,createdById) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)',
            [
              departmentId,
              Number(dto.assigneeId),
              assetCode,
              name,
              String(dto.location ?? '')
                .trim()
                .slice(0, 255) || null,
              qrCode,
              JSON.stringify(checklist),
              inspectionCadence,
              nextInspectionDate,
              maintenanceCadence,
              nextMaintenanceDate,
              dto.active !== false,
              actor.id,
            ],
          );
          id = Number(result.insertId);
        }
      } catch (error) {
        if ((error as { code?: string })?.code === 'ER_DUP_ENTRY')
          throw new ConflictException('Mã thiết bị đã được sử dụng');
        throw error;
      }
      await this.audit(
        manager,
        actor,
        departmentId,
        'equipment',
        id!,
        existing ? 'equipment.update' : 'equipment.create',
        name,
      );
      return this.equipmentById(manager, id!);
    });
  }

  private async equipmentById(db: Db, id: number) {
    const [item] = await db.query(
      'SELECT e.*,d.name departmentName,u.name assigneeName FROM equipment_assets e JOIN departments d ON d.id=e.departmentId JOIN users u ON u.id=e.assigneeId WHERE e.id=?',
      [id],
    );
    return item ? { ...item, checklist: decode(item.checklist) } : null;
  }

  private async canAccessEquipment(
    actor: Actor,
    item: { departmentId: number; assigneeId: number },
    db: Db = this.db,
  ) {
    if (['admin', 'viewer'].includes(actor.role)) return true;
    if (
      actor.departmentId == null ||
      Number(actor.departmentId) !== Number(item.departmentId)
    )
      return false;
    if (actor.role === 'manager') return true;
    if (!['staff', 'leader'].includes(actor.role)) return false;
    if (Number(item.assigneeId) === actor.id) return true;
    if (actor.role !== 'leader') return false;
    const rows = await db.query(
      'SELECT 1 FROM organization_members om JOIN organization_teams ot ON ot.id=om.teamId JOIN users memberUser ON memberUser.id=om.userId WHERE om.userId=? AND ot.leaderId=? AND ot.departmentId=? AND memberUser.departmentId=ot.departmentId AND ot.active=true LIMIT 1',
      [item.assigneeId, actor.id, actor.departmentId],
    );
    return rows.length > 0;
  }
  async equipmentByQr(actor: Actor, code: string) {
    this.ready();
    if (code.length > 64)
      throw new NotFoundException('Không tìm thấy thiết bị');
    const [item] = await this.db.query(
      'SELECT id,departmentId,assigneeId FROM equipment_assets WHERE qrCode=? AND active=true',
      [code],
    );
    if (!item) throw new NotFoundException('Không tìm thấy thiết bị');
    if (!(await this.canAccessEquipment(actor, item)))
      throw new ForbiddenException('Thiết bị ngoài phạm vi được giao');
    return this.equipmentById(this.db, Number(item.id));
  }

  async inspectEquipment(actor: Actor, id: number, dto: CreateInspectionDto) {
    this.ready();
    return this.db.transaction(async (manager) => {
      const [equipment] = await manager.query(
        'SELECT * FROM equipment_assets WHERE id=? AND active=true FOR UPDATE',
        [id],
      );
      if (!equipment) throw new NotFoundException('Không tìm thấy thiết bị');
      if (
        actor.role === 'viewer' ||
        !(await this.canAccessEquipment(actor, equipment, manager))
      )
        throw new ForbiddenException('Không được kiểm tra thiết bị này');
      const checklist = decode(equipment.checklist) as string[];
      const results = Array.isArray(dto.results) ? dto.results : [];
      assertOperationalText(dto.notes, ...results.map((result) => result.note));
      if (
        results.length !== checklist.length ||
        results.some(
          (result: any, index: number) =>
            Number(result.itemIndex) !== index + 1 ||
            typeof result.passed !== 'boolean',
        )
      )
        throw new BadRequestException(
          'Cần trả lời đầy đủ checklist theo thứ tự',
        );
      const passed = results.every((result: any) => result.passed);
      const scheduledDate = String(equipment.nextInspectionDate).slice(0, 10);
      const result = await manager.query(
        'INSERT INTO equipment_inspections(assetId,inspectorId,dueDate,result,checklistResults,notes) VALUES(?,?,?,?,?,?)',
        [
          id,
          actor.id,
          scheduledDate,
          passed ? 'passed' : 'failed',
          JSON.stringify(
            results.map((item: any) => ({
              item: checklist[item.itemIndex - 1],
              passed: item.passed,
              note:
                String(item.note ?? '')
                  .trim()
                  .slice(0, 1000) || null,
            })),
          ),
          String(dto.notes ?? '')
            .trim()
            .slice(0, 2000) || null,
        ],
      );
      const nextDate = nextOccurrence(
        scheduledDate,
        equipment.inspectionCadence,
        scheduledDate,
      );
      await manager.query(
        'UPDATE equipment_assets SET nextInspectionDate=?,updatedAt=NOW() WHERE id=?',
        [nextDate, id],
      );
      await this.audit(
        manager,
        actor,
        Number(equipment.departmentId),
        'equipment_inspection',
        Number(result.insertId),
        passed ? 'inspection.passed' : 'inspection.failed',
        equipment.name,
      );
      return {
        id: Number(result.insertId),
        assetId: id,
        result: passed ? 'passed' : 'failed',
        nextInspectionDate: nextDate,
      };
    });
  }

  async maintainEquipment(
    actor: Actor,
    id: number,
    dto: EquipmentMaintenanceDto,
  ) {
    this.ready();
    const notes = dto.notes.trim();
    assertOperationalText(notes);
    return this.db.transaction(async (manager) => {
      const [equipment] = await manager.query(
        'SELECT * FROM equipment_assets WHERE id=? AND active=true FOR UPDATE',
        [id],
      );
      if (!equipment) throw new NotFoundException('Không tìm thấy thiết bị');
      const departmentId = Number(equipment.departmentId);
      if (
        actor.role === 'viewer' ||
        !(await this.canAccessEquipment(actor, equipment, manager))
      )
        throw new ForbiddenException('Không được ghi nhận bảo trì thiết bị');
      if (
        equipment.maintenanceCadence === 'none' ||
        !equipment.nextMaintenanceDate
      )
        throw new BadRequestException('Thiết bị chưa có lịch bảo trì định kỳ');
      const dueDate = String(equipment.nextMaintenanceDate).slice(0, 10);
      const nextDate = nextOccurrence(
        dueDate,
        equipment.maintenanceCadence,
        dueDate,
      );
      const result = await manager.query(
        'INSERT INTO equipment_maintenance(assetId,performerId,dueDate,notes) VALUES(?,?,?,?)',
        [id, actor.id, dueDate, notes],
      );
      await manager.query(
        'UPDATE equipment_assets SET nextMaintenanceDate=?,updatedAt=NOW() WHERE id=?',
        [nextDate, id],
      );
      await this.audit(
        manager,
        actor,
        departmentId,
        'equipment_maintenance',
        Number(result.insertId),
        'maintenance.completed',
        equipment.name,
      );
      return {
        id: Number(result.insertId),
        assetId: id,
        dueDate,
        nextMaintenanceDate: nextDate,
      };
    });
  }
}
