import { Repository } from 'typeorm';
import { CheckTaskDto } from './dto/check-task.dto';
import { TaskLogEntity } from './entities/task-log.entity';
export declare class TaskLogsService {
    private readonly taskLogsRepository;
    constructor(taskLogsRepository: Repository<TaskLogEntity>);
    checkTask(dto: CheckTaskDto): Promise<TaskLogEntity>;
    getStatsForPeriod(userId: number, periodType: 'week' | 'month'): {
        userId: number;
        periodType: "month" | "week";
        periodValue: string;
        completedCount: number;
        lateCount: number;
        score: number;
    };
}
