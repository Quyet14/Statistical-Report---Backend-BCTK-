import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Repository } from 'typeorm';
import { TaskEntity } from '../tasks/entities/task.entity';
import { NotificationEntity } from './entities/notification.entity';
export declare class NotificationsService implements OnModuleInit, OnModuleDestroy {
    private readonly notificationsRepository;
    private readonly tasksRepository;
    private reminderInterval?;
    constructor(notificationsRepository: Repository<NotificationEntity>, tasksRepository: Repository<TaskEntity>);
    onModuleInit(): Promise<void>;
    onModuleDestroy(): void;
    findForUser(userId: number): Promise<NotificationEntity[]>;
    markAsRead(id: number, userId: number): Promise<NotificationEntity | null>;
    createTaskReminders(): Promise<void>;
    private getVietnamDate;
    private addDays;
    private toDateKey;
}
