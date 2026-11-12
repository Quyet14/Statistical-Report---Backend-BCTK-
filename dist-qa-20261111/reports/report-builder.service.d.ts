import { DataSource } from 'typeorm';
export declare const builderEnabled: () => boolean;
export declare const reportColumns: {
    id: string;
    title: string;
    assignee: string;
    department: string;
    status: string;
    priority: string;
    dueDate: string;
    progress: string;
    completedAt: string;
};
type Config = {
    period: string;
    scope: string;
    scopeId?: number;
    columns: string[];
    status?: string;
    priority?: string;
};
export declare function nextReportRun(period: string, hour: number, now?: Date): number;
export declare class ReportBuilderService {
    private readonly db;
    constructor(db: DataSource);
    private ready;
    private config;
    list(actor: any): Promise<{
        items: any;
        columns: {
            id: string;
            title: string;
            assignee: string;
            department: string;
            status: string;
            priority: string;
            dueDate: string;
            progress: string;
            completedAt: string;
        };
    }>;
    save(id: number | null, dto: {
        title: string;
        config: Config;
        version?: number;
        active?: boolean;
    }, actor: any): Promise<{
        id: number;
    }>;
    private template;
    preview(id: number, date: string | undefined, page: number, actor: any, exportAll?: boolean): Promise<{
        template: {
            id: any;
            title: any;
            version: any;
        };
        bounds: {
            start: string;
            end: string;
        };
        columns: any;
        rows: any;
        total: number;
        page: number;
        pageSize: number;
    }>;
    schedules(actor: any): Promise<{
        items: any;
        people: any;
        jobs: any;
        deliveryEnabled: boolean;
    }>;
    saveSchedule(id: number | null, dto: {
        templateId: number;
        recipients: number[];
        hourVN: number;
        active: boolean;
        version?: number;
    }, actor: any): Promise<{
        id: number;
    }>;
    protected deliver(to: string, subject: string, bytes: Buffer, jobId: number): Promise<void>;
    tick(now?: Date): Promise<void>;
}
export {};
