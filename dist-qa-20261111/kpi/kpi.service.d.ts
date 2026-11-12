import { KpiPolicyService } from './kpi-policy.service';
import { Repository } from 'typeorm';
import { KpiScoreEntity } from './entities/kpi-score.entity';
import { UserEntity } from '../users/entities/user.entity';
import { TaskEntity } from '../tasks/entities/task.entity';
import type { AuthenticatedUser } from '../common/guards/jwt-auth.guard';
export declare class KpiService {
    private readonly scoresRepository;
    private readonly usersRepository;
    private readonly tasksRepository;
    private readonly policies?;
    constructor(scoresRepository: Repository<KpiScoreEntity>, usersRepository: Repository<UserEntity>, tasksRepository: Repository<TaskEntity>, policies?: KpiPolicyService | undefined);
    private periodTasks;
    private counts;
    getUserKpi(userId: number, periodType: 'week' | 'month' | 'quarter' | 'year', viewer: AuthenticatedUser, date?: string): Promise<any>;
    getRanking(periodType: 'week' | 'month' | 'quarter' | 'year', viewer: AuthenticatedUser, date?: string): Promise<any[]>;
}
