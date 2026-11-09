import { collaborationEnabled } from '../work/work-collaboration-policy';
import { Injectable } from '@nestjs/common';
import { WorkService } from '../work/work.service';
import { WorkActor } from '../work/work-policy';
@Injectable()
export class TasksService {
  constructor(private readonly work: WorkService) {}
  findAll(actor: WorkActor, assigneeId?: number) {
    return this.work.list(actor, assigneeId);
  }
  findOne(id: number, actor: WorkActor) {
    return this.work.findOne(id, actor);
  }
  getMine(actor: WorkActor) {
    return this.work.list(
      actor,
      actor.role === 'staff' && collaborationEnabled() ? undefined : actor.id,
    );
  }
  create(dto: any, actor: WorkActor) {
    return this.work.create(dto, actor);
  }
  update(id: number, dto: any, actor: WorkActor) {
    return this.work.update(id, dto, actor);
  }
  remove(id: number, actor: WorkActor) {
    return this.work.remove(id, actor);
  }
  addChecklistItem(id: number, actor: WorkActor, dto: any) {
    return this.work.checklist(id, undefined, dto, actor);
  }
  updateChecklistItem(id: number, itemId: number, actor: WorkActor, dto: any) {
    return this.work.checklist(id, itemId, dto, actor);
  }
}
