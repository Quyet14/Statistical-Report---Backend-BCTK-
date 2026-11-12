import { DataSource } from 'typeorm';
import { WorkActor } from './work-policy';
import { WorkService } from './work.service';
export declare class WorkCollaborationService {
    private readonly db;
    private readonly work;
    constructor(db: DataSource, work: WorkService);
    private ready;
    private locked;
    private manager;
    private planning;
    private tx;
    private audit;
    details(id: number, actor: WorkActor): Promise<{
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
    participants(id: number, userIds: number[], actor: WorkActor): Promise<{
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
    approvals(id: number, reviewerIds: number[], actor: WorkActor): Promise<{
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
    field(id: number, itemId: number, dto: {
        type: string;
        min?: number;
        max?: number;
    }, actor: WorkActor): Promise<{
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
    private audience;
    comments(id: number, actor: WorkActor, rawPage?: number): Promise<{
        items: any;
        total: number;
        page: number;
    }>;
    comment(id: number, body: string, mentions: number[], actor: WorkActor): Promise<{
        id: number;
    }>;
    removeComment(id: number, commentId: number, actor: WorkActor): Promise<{
        deleted: boolean;
    }>;
}
