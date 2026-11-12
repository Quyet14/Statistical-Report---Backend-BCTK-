import { ReportsService } from './reports.service';
export declare class ReportsController {
    private readonly reportsService;
    constructor(reportsService: ReportsService);
    findAll(period?: string, date?: string, scope?: string, scopeId?: string): Promise<{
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
    generate(): Promise<{
        generated: number;
        reportIds: any[];
    }>;
}
