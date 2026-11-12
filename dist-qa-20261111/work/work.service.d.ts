import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { WorkActor } from './work-policy';
type Db = DataSource | EntityManager;
export declare class WorkService implements OnModuleInit, OnModuleDestroy {
    private readonly db;
    private timer?;
    constructor(db: DataSource);
    enabled(): boolean;
    private requireFeature;
    onModuleInit(): void;
    onModuleDestroy(): void;
    private tx;
    private join;
    private fields;
    task(id: number, actor: WorkActor, db?: Db, lock?: boolean, deleted?: boolean): Promise<any>;
    private decorate;
    findOne(id: number, actor: WorkActor, source?: Db): Promise<any>;
    list(actor: WorkActor, assigneeId?: number): Promise<any[]>;
    page(actor: WorkActor, query?: any): Promise<{
        items: any[];
        total: number;
        page: number;
        limit: number;
    }>;
    validateAssignment(assigneeId: number, reviewerId: number | undefined, actor: WorkActor, db?: Db): Promise<any>;
    private people;
    private audit;
    private metadata;
    private insert;
    create(dto: any, actor: WorkActor): Promise<any>;
    update(id: number, dto: any, actor: WorkActor): Promise<any>;
    checklist(taskId: number, itemId: number | undefined, dto: any, actor: WorkActor, existing?: EntityManager): Promise<any>;
    configureReview(id: number, reviewerId: number | undefined, actor: WorkActor): Promise<any>;
    review(id: number, action: string, reason: string | undefined, actor: WorkActor): Promise<any>;
    remove(id: number, actor: WorkActor): Promise<{
        deleted: boolean;
    }>;
    restore(id: number, actor: WorkActor): Promise<any>;
    activity(actor: WorkActor, query: any): Promise<{
        items: any;
        total: number;
        page: number;
        limit: number;
    }>;
    lookups(actor: WorkActor): Promise<{
        assignees: any;
        reviewers: any;
    }>;
    templates(actor: WorkActor): Promise<any>;
    saveTemplate(id: number | undefined, dto: any, actor: WorkActor): Promise<{
        id: number;
        version: number;
    }>;
    generateDue(actor?: WorkActor): Promise<{
        generated: number;
    }>;
}
export {};
