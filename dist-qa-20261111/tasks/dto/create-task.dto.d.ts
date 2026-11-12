export declare class CreateTaskDto {
    reviewerId?: number;
    title: string;
    titleEn?: string;
    assigneeId: number;
    dueDate?: string;
    priority: 'low' | 'medium' | 'high';
    isRecurring: boolean;
    status?: 'todo' | 'doing' | 'done';
    progress?: number;
    checklist?: string[];
    checklistEn?: string[];
}
