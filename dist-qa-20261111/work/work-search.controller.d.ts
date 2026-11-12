import { DataSource } from 'typeorm';
import { WorkActor } from './work-policy';
export declare class WorkSearchController {
    private readonly db;
    constructor(db: DataSource);
    capabilities(): {
        enabled: boolean;
    };
    search(req: {
        user: WorkActor;
    }, raw?: string, type?: string, rawPage?: string): Promise<{
        query: string;
        page: number;
        limit: number;
        groups: any[];
    }>;
}
