export type KpiPolicyConfig = {
    completionWeight: number;
    onTimeWeight: number;
    volumeWeight: number;
    target: number;
    low: number;
    medium: number;
    high: number;
};
export declare const defaultPolicy: KpiPolicyConfig;
export declare function validateKpiPolicy(value: KpiPolicyConfig): KpiPolicyConfig;
export declare function calculateKpi(tasks: Array<{
    status: string;
    priority?: string;
    dueDate?: string;
    completedDay?: string;
}>, config?: KpiPolicyConfig): {
    score: number;
    weightedTotal: number;
    weightedCompleted: number;
    completionRate: number;
    onTimeRate: number;
    volumeAttainment: number;
    provisional: boolean;
    policyConfig: KpiPolicyConfig;
};
