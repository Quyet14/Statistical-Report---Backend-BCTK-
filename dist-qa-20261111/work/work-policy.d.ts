export type WorkActor = {
    id: number;
    name?: string;
    role: string;
    departmentId?: number | null;
};
export declare function workScope(actor: WorkActor): {
    sql: string;
    values: number[];
};
export declare function vietnamDay(date?: Date): string;
export declare function validDay(value: unknown): string;
export declare function nextOccurrence(day: string, cadence: string, anchor: string): string;
export declare function reviewAction(task: {
    assigneeId: number;
    reviewerId?: number;
    approvalState?: string;
}, actor: WorkActor, action: string, reason?: string): void;
export declare function vietnamTimestamp(date?: Date): string;
