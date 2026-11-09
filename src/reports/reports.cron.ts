import { Injectable } from '@nestjs/common';
import { ReportsService } from './reports.service';
@Injectable()
export class ReportsCron {
  constructor(private readonly reports: ReportsService) {}
  generateWeeklyReports() {
    return this.reports.generate('week');
  }
  generateMonthlyReports() {
    return this.reports.generate('month');
  }
}
