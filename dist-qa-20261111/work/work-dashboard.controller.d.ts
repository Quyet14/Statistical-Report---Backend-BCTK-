import { DataSource } from 'typeorm';
import { WorkActor } from './work-policy';
export declare class WorkDashboardController {
    private readonly db;
    constructor(db: DataSource);
    capabilities(): {
        enabled: boolean;
    };
    overview(req: {
        user: WorkActor;
    }): Promise<{
        role: string;
        departmentId: number | null;
        day: string;
        since: string;
        counts: {
            [k: string]: number;
        };
        myAwaitingApproval: number;
        pendingHandoffs: number;
        timeSeconds: number;
        requiredFields: number;
        trend: any;
        distribution: any;
    }>;
}
