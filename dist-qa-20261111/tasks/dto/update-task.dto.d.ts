export declare class UpdateTaskDto {
    reviewerId?: number;
    title?: string;
    assigneeId?: number;
    dueDate?: string;
    priority?: 'low' | 'medium' | 'high';
    isRecurring?: boolean;
    status?: 'todo' | 'doing' | 'done';
    progress?: number;
}
