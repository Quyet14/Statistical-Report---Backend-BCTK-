export declare class TaskLogEntity {
    id: number;
    taskId: number;
    userId: number;
    logDate: string;
    status: 'pending' | 'done' | 'late';
}
