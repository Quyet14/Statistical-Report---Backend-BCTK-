import { WorkService } from './work.service';
declare class ReviewDto {
    action: string;
    reason?: string;
}
declare class ReviewerDto {
    reviewerId?: number;
}
declare class TemplateDto {
    title: string;
    assigneeId: number;
    reviewerId?: number;
    cadence: string;
    startDate: string;
    priority?: string;
    checklist?: string[];
    active?: boolean;
}
export declare class WorkController {
    private readonly work;
    constructor(work: WorkService);
    capabilities(): {
        enabled: boolean;
    };
    page(req: any, query: any): Promise<{
        items: any[];
        total: number;
        page: number;
        limit: number;
    }>;
    lookups(req: any): Promise<{
        assignees: any;
        reviewers: any;
    }>;
    activity(req: any, query: any): Promise<{
        items: any;
        total: number;
        page: number;
        limit: number;
    }>;
    templates(req: any): Promise<any>;
    createTemplate(req: any, dto: TemplateDto): Promise<{
        id: number;
        version: number;
    }>;
    updateTemplate(id: number, req: any, dto: TemplateDto): Promise<{
        id: number;
        version: number;
    }>;
    generate(req: any): Promise<{
        generated: number;
    }>;
    reviewer(id: number, req: any, dto: ReviewerDto): Promise<any>;
    review(id: number, req: any, dto: ReviewDto): Promise<any>;
    restore(id: number, req: any): Promise<any>;
}
export {};
