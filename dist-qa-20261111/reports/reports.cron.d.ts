import { ReportsService } from './reports.service';
export declare class ReportsCron {
    private readonly reports;
    constructor(reports: ReportsService);
    generateWeeklyReports(): Promise<{
        generated: number;
        reportIds: any[];
    }>;
    generateMonthlyReports(): Promise<{
        generated: number;
        reportIds: any[];
    }>;
}
