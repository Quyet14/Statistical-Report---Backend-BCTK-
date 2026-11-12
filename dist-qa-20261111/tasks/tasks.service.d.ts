import { WorkService } from '../work/work.service';
import { WorkActor } from '../work/work-policy';
export declare class TasksService {
    private readonly work;
    constructor(work: WorkService);
    findAll(actor: WorkActor, assigneeId?: number): Promise<any[]>;
    findOne(id: number, actor: WorkActor): Promise<any>;
    getMine(actor: WorkActor): Promise<any[]>;
    create(dto: any, actor: WorkActor): Promise<any>;
    update(id: number, dto: any, actor: WorkActor): Promise<any>;
    remove(id: number, actor: WorkActor): Promise<{
        deleted: boolean;
    }>;
    addChecklistItem(id: number, actor: WorkActor, dto: any): Promise<any>;
    updateChecklistItem(id: number, itemId: number, actor: WorkActor, dto: any): Promise<any>;
}
