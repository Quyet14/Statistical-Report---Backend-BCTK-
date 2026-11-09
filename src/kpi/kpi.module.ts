import { KpiPolicyController } from './kpi-policy.controller';
import { KpiPolicyService } from './kpi-policy.service';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { KpiController } from './kpi.controller';
import { KpiService } from './kpi.service';
import { KpiScoreEntity } from './entities/kpi-score.entity';
import { UserEntity } from '../users/entities/user.entity';
import { TaskEntity } from '../tasks/entities/task.entity';

@Module({
  imports: [TypeOrmModule.forFeature([KpiScoreEntity, UserEntity, TaskEntity])],
  controllers: [KpiController, KpiPolicyController],
  providers: [KpiService, KpiPolicyService],
  exports: [KpiService],
})
export class KpiModule {}
