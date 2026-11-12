import { WorkCollaborationService } from './work-collaboration.service';
import { WorkService } from './work.service';
declare class ParticipantsDto {
    userIds: number[];
}
declare class ApprovalsDto {
    reviewerIds: number[];
}
declare class FieldDto {
    type: string;
    min?: number;
    max?: number;
}
declare class ValueDto {
    value?: number;
    sign?: boolean;
    completed: boolean;
}
declare class CommentDto {
    body: string;
    mentions: number[];
}
export declare class WorkCollaborationController {
    private readonly service;
    private readonly work;
    constructor(service: WorkCollaborationService, work: WorkService);
    capabilities(): {
        enabled: boolean;
    };
    details(id: number, req: any): Promise<{
        participants: any;
        steps: any;
        fields: any;
        people: any;
        mentionPeople: any;
        canEditMembers: boolean;
        canPlan: boolean;
        canFill: any;
        canComment: boolean;
    }>;
    participants(id: number, dto: ParticipantsDto, req: any): Promise<{
        participants: any;
        steps: any;
        fields: any;
        people: any;
        mentionPeople: any;
        canEditMembers: boolean;
        canPlan: boolean;
        canFill: any;
        canComment: boolean;
    }>;
    approvals(id: number, dto: ApprovalsDto, req: any): Promise<{
        participants: any;
        steps: any;
        fields: any;
        people: any;
        mentionPeople: any;
        canEditMembers: boolean;
        canPlan: boolean;
        canFill: any;
        canComment: boolean;
    }>;
    field(id: number, itemId: number, dto: FieldDto, req: any): Promise<{
        participants: any;
        steps: any;
        fields: any;
        people: any;
        mentionPeople: any;
        canEditMembers: boolean;
        canPlan: boolean;
        canFill: any;
        canComment: boolean;
    }>;
    value(id: number, itemId: number, dto: ValueDto, req: any): Promise<any>;
    comments(id: number, page: number, req: any): Promise<{
        items: any;
        total: number;
        page: number;
    }>;
    comment(id: number, dto: CommentDto, req: any): Promise<{
        id: number;
    }>;
    remove(id: number, commentId: number, req: any): Promise<{
        deleted: boolean;
    }>;
}
export {};
