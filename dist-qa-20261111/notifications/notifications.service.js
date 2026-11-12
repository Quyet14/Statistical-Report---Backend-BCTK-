"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.NotificationsService = void 0;
const work_collaboration_policy_1 = require("../work/work-collaboration-policy");
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const typeorm_2 = require("typeorm");
const task_entity_1 = require("../tasks/entities/task.entity");
const notification_entity_1 = require("./entities/notification.entity");
let NotificationsService = class NotificationsService {
    notificationsRepository;
    tasksRepository;
    reminderInterval;
    constructor(notificationsRepository, tasksRepository) {
        this.notificationsRepository = notificationsRepository;
        this.tasksRepository = tasksRepository;
    }
    async onModuleInit() {
        await this.createTaskReminders().catch(() => common_1.Logger.warn('Task reminder generation failed; will retry', 'Notifications'));
        this.reminderInterval = setInterval(() => {
            void this.createTaskReminders().catch(() => common_1.Logger.warn('Task reminder generation failed; will retry', 'Notifications'));
        }, 15 * 60 * 1000);
    }
    onModuleDestroy() {
        if (this.reminderInterval)
            clearInterval(this.reminderInterval);
    }
    async findForUser(userId) {
        return this.notificationsRepository.find({
            where: { userId },
            order: { createdAt: 'DESC' },
            take: 50,
        });
    }
    async markAsRead(id, userId) {
        const notification = await this.notificationsRepository.findOneBy({
            id,
            userId,
        });
        if (notification && !notification.readAt) {
            notification.readAt = new Date();
            await this.notificationsRepository.save(notification);
        }
        return this.notificationsRepository.findOneBy({ id, userId });
    }
    async createTaskReminders() {
        const today = this.getVietnamDate();
        const tomorrow = this.addDays(today, 1);
        const tasks = process.env.WORK_FOUNDATION_ENABLED === 'true'
            ? await this.tasksRepository
                .createQueryBuilder('task')
                .leftJoin('task_operations', 'operation', 'operation.taskId=task.id')
                .where('operation.deletedAt IS NULL')
                .andWhere('task.status != :status', { status: 'done' })
                .andWhere('task.dueDate <= :date', { date: tomorrow })
                .getMany()
            : await this.tasksRepository.find();
        const preferences = new Map();
        if ((0, work_collaboration_policy_1.collaborationEnabled)() && tasks.length) {
            const ids = [
                ...new Set(tasks.map((task) => task.assigneeId).filter(Boolean)),
            ];
            if (ids.length) {
                const rows = await this.notificationsRepository.query('SELECT userId,upcoming,overdue FROM notification_preferences WHERE userId IN (' +
                    ids.map(() => '?').join(',') +
                    ')', ids);
                rows.forEach((row) => preferences.set(row.userId, row));
            }
        }
        for (const task of tasks) {
            if (!task.assigneeId || task.status === 'done' || !task.dueDate)
                continue;
            const dueDate = this.toDateKey(task.dueDate);
            const type = dueDate < today
                ? 'overdue'
                : dueDate <= tomorrow
                    ? 'upcoming'
                    : undefined;
            if (!type)
                continue;
            if (preferences.get(task.assigneeId)?.[type] === 0 ||
                preferences.get(task.assigneeId)?.[type] === false)
                continue;
            const title = type === 'overdue' ? 'Task đã quá hạn' : 'Task sắp đến hạn';
            const message = type === 'overdue'
                ? `Task "${task.title}" đã quá hạn từ ${dueDate}.`
                : `Task "${task.title}" cần hoàn thành trước ${dueDate}.`;
            await this.notificationsRepository
                .createQueryBuilder()
                .insert()
                .values({
                taskId: task.id,
                userId: task.assigneeId,
                title,
                message,
                type,
                notificationDate: today,
            })
                .orIgnore()
                .updateEntity(false)
                .execute();
        }
    }
    getVietnamDate() {
        const parts = new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).formatToParts(new Date());
        const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
        return `${values.year}-${values.month}-${values.day}`;
    }
    addDays(dateKey, days) {
        const date = new Date(`${dateKey}T00:00:00Z`);
        date.setUTCDate(date.getUTCDate() + days);
        return date.toISOString().slice(0, 10);
    }
    toDateKey(value) {
        if (typeof value === 'string')
            return value.slice(0, 10);
        return new Intl.DateTimeFormat('en-CA', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
        }).format(value);
    }
};
exports.NotificationsService = NotificationsService;
exports.NotificationsService = NotificationsService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(notification_entity_1.NotificationEntity)),
    __param(1, (0, typeorm_1.InjectRepository)(task_entity_1.TaskEntity)),
    __metadata("design:paramtypes", [typeorm_2.Repository,
        typeorm_2.Repository])
], NotificationsService);
//# sourceMappingURL=notifications.service.js.map