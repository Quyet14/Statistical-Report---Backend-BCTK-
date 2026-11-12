import { Request } from 'express';
import { NotificationsService } from './notifications.service';
export declare class NotificationsController {
    private readonly notificationsService;
    constructor(notificationsService: NotificationsService);
    findForUser(req: Request & {
        user: {
            id: number;
        };
    }): Promise<import("./entities/notification.entity").NotificationEntity[]>;
    markAsRead(id: string, req: Request & {
        user: {
            id: number;
        };
    }): Promise<import("./entities/notification.entity").NotificationEntity | null>;
}
