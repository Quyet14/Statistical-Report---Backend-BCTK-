import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ReportBuilderService } from './report-builder.service';
declare class ConfigDto {
    period: string;
    scope: string;
    scopeId?: number;
    columns: string[];
    status?: string;
    priority?: string;
}
declare class TemplateDto {
    title: string;
    config: ConfigDto;
    version?: number;
    active?: boolean;
}
declare class ScheduleDto {
    templateId: number;
    recipients: number[];
    hourVN: number;
    active: boolean;
    version?: number;
}
export declare class ReportBuilderController {
    private readonly service;
    constructor(service: ReportBuilderService);
    capabilities(): {
        enabled: boolean;
    };
    list(req: any): Promise<{
        items: any;
        columns: {
            id: string;
            title: string;
            assignee: string;
            department: string;
            status: string;
            priority: string;
            dueDate: string;
            progress: string;
            completedAt: string;
        };
    }>;
    create(dto: TemplateDto, req: any): Promise<{
        id: number;
    }>;
    update(id: number, dto: TemplateDto, req: any): Promise<{
        id: number;
    }>;
    preview(id: number, date: string | undefined, page: string | undefined, req: any): Promise<{
        template: {
            id: any;
            title: any;
            version: any;
        };
        bounds: {
            start: string;
            end: string;
        };
        columns: any;
        rows: any;
        total: number;
        page: number;
        pageSize: number;
    }>;
    export(id: number, date: string | undefined, req: any): Promise<{
        template: {
            id: any;
            title: any;
            version: any;
        };
        bounds: {
            start: string;
            end: string;
        };
        columns: any;
        rows: any;
        total: number;
        page: number;
        pageSize: number;
    }>;
    schedules(req: any): Promise<{
        items: any;
        people: any;
        jobs: any;
        deliveryEnabled: boolean;
    }>;
    schedule(dto: ScheduleDto, req: any): Promise<{
        id: number;
    }>;
    updateSchedule(id: number, dto: ScheduleDto, req: any): Promise<{
        id: number;
    }>;
}
export declare class ReportDeliveryWorker implements OnModuleInit, OnModuleDestroy {
    private readonly service;
    private timer?;
    private running;
    constructor(service: ReportBuilderService);
    onModuleInit(): void;
    onModuleDestroy(): void;
}
export {};
