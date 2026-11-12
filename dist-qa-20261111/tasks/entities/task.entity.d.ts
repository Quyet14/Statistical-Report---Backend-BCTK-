export declare class TaskEntity {
    id: number;
    title: string;
    assigneeId?: number;
    createdById?: number;
    dueDate?: string;
    priority: 'low' | 'medium' | 'high';
    isRecurring: boolean;
    status: 'todo' | 'doing' | 'done';
    progress: number;
    createdAt?: Date;
}
