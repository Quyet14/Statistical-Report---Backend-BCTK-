import { WorkOfflineController } from '../work/work-offline.controller';
import { WorkOfflineService } from '../work/work-offline.service';
import { WorkDashboardController } from '../work/work-dashboard.controller';
import { WorkCollaborationService } from '../work/work-collaboration.service';
import { WorkCollaborationController } from '../work/work-collaboration.controller';
import { WorkSearchController } from '../work/work-search.controller';
import { ReviewDelegationService } from '../work/review-delegation.service';
import { ReviewDelegationController } from '../work/review-delegation.controller';
import { WorkCoordinationService } from '../work/work-coordination.service';
import { WorkCoordinationController } from '../work/work-coordination.controller';
import { TaskDependenciesService } from '../work/task-dependencies.service';
import { TaskDependenciesController } from '../work/task-dependencies.controller';
import { Module } from '@nestjs/common';
import { WorkService } from '../work/work.service';
import { WorkController } from '../work/work.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { TasksController } from './tasks.controller';
import { TasksService } from './tasks.service';
import { TaskEntity } from './entities/task.entity';
import { TaskChecklistItemEntity } from './entities/task-checklist-item.entity';
import { TaskLogEntity } from '../task-logs/entities/task-log.entity';
import { TaskLogsService } from '../task-logs/task-logs.service';
import { UserEntity } from '../users/entities/user.entity';
import { DepartmentEntity } from '../departments/entities/department.entity';
import { HospitalOperationsController } from '../hospital-operations/hospital-operations.controller';
import { HospitalOperationsService } from '../hospital-operations/hospital-operations.service';
import { TaskEvidenceService } from './task-evidence.service';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      TaskEntity,
      TaskChecklistItemEntity,
      TaskLogEntity,
      UserEntity,
      DepartmentEntity,
    ]),
  ],
  controllers: [
    WorkOfflineController,
    WorkDashboardController,
    WorkCollaborationController,
    WorkSearchController,
    ReviewDelegationController,
    WorkCoordinationController,
    TasksController,
    WorkController,
    HospitalOperationsController,
    TaskDependenciesController,
  ],
  providers: [
    WorkOfflineService,
    WorkCollaborationService,
    ReviewDelegationService,
    WorkCoordinationService,
    TaskDependenciesService,
    TasksService,
    TaskEvidenceService,
    TaskLogsService,
    WorkService,
    HospitalOperationsService,
  ],
  exports: [TasksService],
})
export class TasksModule {}
