import { DataSource } from 'typeorm';
import { WorkActor } from './work-policy';
export declare class ReviewDelegationService {
    private readonly db;
    constructor(db: DataSource);
    private ready;
    list(actor: WorkActor): Promise<{
        items: any;
        people: any;
    }>;
    create(dto: {
        delegateId: number;
        fromDate: string;
        toDate: string;
        reason: string;
    }, actor: WorkActor): Promise<{
        id: number;
    }>;
    revoke(id: number, actor: WorkActor): Promise<{
        revoked: boolean;
    }>;
}
