export declare class KpiScoreEntity {
    id: number;
    userId: number;
    periodType: 'week' | 'month';
    periodValue: string;
    completedCount: number;
    lateCount: number;
    score: number;
}
