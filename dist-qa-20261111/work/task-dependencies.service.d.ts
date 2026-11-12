import { DataSource } from 'typeorm';
import { WorkService } from './work.service';
import { WorkActor } from './work-policy';
export declare class TaskDependenciesService {
    private readonly db;
    private readonly work;
    constructor(db: DataSource, work: WorkService);
    private requireFeature;
    private editable;
    get(id: number, actor: WorkActor): Promise<{
        items: any;
        blocked: any;
        canEdit: boolean;
    }>;
    save(id: number, parentIds: number[], actor: WorkActor): Promise<{
        items: any;
        blocked: any;
        canEdit: boolean;
    }>;
}
