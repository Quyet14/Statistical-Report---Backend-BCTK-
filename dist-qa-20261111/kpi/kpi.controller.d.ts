import { KpiService } from './kpi.service';
import type { AuthenticatedUser } from '../common/guards/jwt-auth.guard';
export declare class KpiController {
    private readonly kpiService;
    constructor(kpiService: KpiService);
    getUserKpi(id: number, req: {
        user: AuthenticatedUser;
    }, period?: string, date?: string): Promise<any>;
    getRanking(req: {
        user: AuthenticatedUser;
    }, period?: string, date?: string): Promise<any[]>;
}
