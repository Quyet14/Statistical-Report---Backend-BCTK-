export declare class ReportEntity {
    id: number;
    periodType: 'week' | 'month';
    periodValue: string;
    scope: 'user' | 'department' | 'branch' | 'company';
    scopeId?: number;
    data: Record<string, any>;
    generatedAt?: Date;
}
