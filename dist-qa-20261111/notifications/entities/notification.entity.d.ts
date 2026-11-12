export declare class NotificationEntity {
    id: number;
    taskId: number;
    userId: number;
    title: string;
    message: string;
    type: 'upcoming' | 'overdue' | 'mention' | 'handoff' | 'approval';
    eventKey: string;
    href?: string;
    notificationDate: string;
    readAt?: Date;
    createdAt: Date;
}
