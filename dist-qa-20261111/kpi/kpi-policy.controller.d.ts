import { KpiPolicyService } from './kpi-policy.service';
import { KpiService } from './kpi.service';
declare class ConfigDto {
    completionWeight: number;
    onTimeWeight: number;
    volumeWeight: number;
    target: number;
    low: number;
    medium: number;
    high: number;
}
declare class PolicyDto {
    title: string;
    departmentId: number;
    position: string;
    periodType: 'week' | 'month' | 'quarter' | 'year';
    effectiveFrom: string;
    config: ConfigDto;
}
declare class PositionDto {
    position: string;
}
declare class FreezeDto {
    period: 'week' | 'month' | 'quarter' | 'year';
    date: string;
}
export declare class KpiPolicyController {
    private readonly policies;
    private readonly kpi;
    constructor(policies: KpiPolicyService, kpi: KpiService);
    capabilities(): {
        policies: boolean;
        history: boolean;
    };
    list(req: any): Promise<{
        departments: any;
        people: any;
        policies: any;
    }>;
    save(req: any, dto: PolicyDto): Promise<{
        id: number;
        version: number;
    }>;
    assign(req: any, id: number, dto: PositionDto): Promise<{
        userId: number;
        position: string;
    }>;
    history(req: any, id: number): Promise<any>;
    freeze(req: any, dto: FreezeDto): Promise<{
        start: string;
        end: string;
        created: number;
        existing: number;
    }>;
}
export {};
