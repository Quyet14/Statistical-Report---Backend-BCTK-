import { DataSource, Repository } from 'typeorm';
import { ReportEntity } from './entities/report.entity';
export declare class ReportsService {
    private readonly reports;
    private readonly db;
    constructor(reports: Repository<ReportEntity>, db: DataSource);
    private tasks;
    findAll(period: 'day' | 'week' | 'month', scope: string, scopeId?: number, date?: string): Promise<{
        period: "month" | "day" | "week";
        date: string;
        scope: string;
        scopeId: number | undefined;
        data: {
            totalTasks: any;
            completedTasks: any;
            lateTasks: any;
            avgScore: number;
            onTimeTasks: any;
            completionDateUnknown: any;
            chartData: any[];
            categories: {
                name: unknown;
                progress: number;
                count: any;
                tone: string;
            }[];
            tasks: any;
            highlights: any;
            comparison: {
                previousStart: string;
                previousEnd: string;
                previousTotal: any;
                previousCompleted: any;
                completionRateDelta: number;
                taskCountChangePercent: number | null;
            };
        };
    }>;
    generate(only?: 'week' | 'month'): Promise<{
        generated: number;
        reportIds: any[];
    }>;
    saveReport(periodType: 'week' | 'month', scope: string, scopeId: number, data: any): Promise<ReportEntity>;
}
