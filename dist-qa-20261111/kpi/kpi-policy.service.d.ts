import { DataSource } from 'typeorm';
import { WorkActor } from '../work/work-policy';
import { KpiPolicyConfig } from './kpi-policy';
export declare class KpiPolicyService {
    private readonly db;
    constructor(db: DataSource);
    enabled(): boolean;
    private ready;
    private scope;
    list(actor: WorkActor): Promise<{
        departments: any;
        people: any;
        policies: any;
    }>;
    save(actor: WorkActor, dto: {
        title: string;
        departmentId: number;
        position: string;
        periodType: 'week' | 'month' | 'quarter' | 'year';
        effectiveFrom: string;
        config: KpiPolicyConfig;
    }): Promise<{
        id: number;
        version: number;
    }>;
    assign(actor: WorkActor, userId: number, position: string): Promise<{
        userId: number;
        position: string;
    }>;
    load(userIds: number[], period: 'week' | 'month' | 'quarter' | 'year', date: string): Promise<{
        policies: any;
        assignments: any;
        snapshots: any;
    }>;
    score(tasks: any[], user: {
        id: number;
        departmentId?: number;
    }, settings: {
        policies: any[];
        assignments: any[];
        snapshots: any[];
    }): any;
    history(userId: number): Promise<any>;
    freeze(actor: WorkActor, period: 'week' | 'month' | 'quarter' | 'year', date: string, rows: any[]): Promise<{
        start: string;
        end: string;
        created: number;
        existing: number;
    }>;
}
