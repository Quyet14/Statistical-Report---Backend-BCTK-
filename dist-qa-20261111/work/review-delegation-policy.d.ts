import { DataSource, EntityManager } from 'typeorm';
import { WorkActor } from './work-policy';
export declare const reviewDelegationEnabled: () => boolean;
export declare function delegatedReviewSql(actor: WorkActor): {
    sql: string;
    values: number[];
};
export declare function canReviewForOwner(db: DataSource | EntityManager, id: number, actor: WorkActor): Promise<boolean>;
