import { DataSource } from 'typeorm';
import { WorkActor } from '../work/work-policy';
export declare class OrganizationService {
    private readonly db;
    constructor(db: DataSource);
    private ready;
    tree(actor: WorkActor): Promise<{
        branches: any;
        departments: any;
        people: any;
        teams: any;
    }>;
    save(id: number | undefined, dto: any, actor: WorkActor): Promise<{
        id: number;
    }>;
}
