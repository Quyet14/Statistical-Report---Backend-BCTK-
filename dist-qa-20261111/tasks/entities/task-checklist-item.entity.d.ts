export declare class TaskChecklistItemEntity {
    id: number;
    taskId: number;
    title: string;
    completed: boolean;
    outcome: 'pending' | 'pass' | 'fail' | 'na';
    completedAt?: Date;
    sortOrder: number;
    createdAt: Date;
}
