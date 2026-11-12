import { DataSource } from 'typeorm';
declare class PolicyDto {
    enabled: boolean;
    hourVN: number;
    retentionDays: number;
}
export declare class BackupController {
    private readonly db;
    constructor(db: DataSource);
    private ready;
    capabilities(): {
        enabled: boolean;
        workerConfigured: boolean;
    };
    list(): Promise<{
        policy: any;
        jobs: any;
    }>;
    policy(dto: PolicyDto, req: any): Promise<{
        saved: boolean;
    }>;
    private enqueue;
    create(req: any): Promise<{
        id: `${string}-${string}-${string}-${string}-${string}`;
        state: string;
    }>;
    verify(id: string, req: any): Promise<{
        id: `${string}-${string}-${string}-${string}-${string}`;
        state: string;
    }>;
}
export {};
