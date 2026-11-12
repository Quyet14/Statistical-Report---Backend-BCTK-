import { TaskLogsService } from './task-logs.service';
import { CheckTaskDto } from './dto/check-task.dto';
export declare class TaskLogsController {
    private readonly taskLogsService;
    constructor(taskLogsService: TaskLogsService);
    checkTask(dto: CheckTaskDto): Promise<import("./entities/task-log.entity").TaskLogEntity>;
}
