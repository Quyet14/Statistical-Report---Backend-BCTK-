import { DataSource } from 'typeorm';
declare class PreferencesDto {
    upcoming: boolean;
    overdue: boolean;
    mentions: boolean;
    handoffs: boolean;
    approvals: boolean;
}
export declare class NotificationPreferencesController {
    private readonly db;
    constructor(db: DataSource);
    capabilities(): {
        enabled: boolean;
    };
    get(req: any): Promise<{
        [k: string]: boolean;
    }>;
    save(req: any, dto: PreferencesDto): Promise<{
        [k: string]: boolean;
    }>;
}
export {};
