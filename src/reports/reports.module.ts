import { HospitalReportsController } from './hospital-reports.controller';
import { HospitalReportsService } from './hospital-reports.service';
import { BackupController } from './backup.controller';
import { ReportBuilderService } from './report-builder.service';
import { ReportBuilderController, ReportDeliveryWorker } from './report-builder.controller';
import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ReportsController } from './reports.controller';
import { ReportsService } from './reports.service';
import { ReportsCron } from './reports.cron';
import { ReportEntity } from './entities/report.entity';
import { TaskEntity } from '../tasks/entities/task.entity';

@Module({
  imports: [TypeOrmModule.forFeature([ReportEntity, TaskEntity])],
  controllers: [HospitalReportsController, ReportsController, ReportBuilderController, BackupController],
  providers: [HospitalReportsService, ReportsService, ReportsCron, ReportBuilderService, ReportDeliveryWorker],
  exports: [ReportsService],
})
export class ReportsModule {}
