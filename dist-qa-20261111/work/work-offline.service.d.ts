import { DataSource } from 'typeorm';
import { WorkActor } from './work-policy';
import { WorkService } from './work.service';
export declare const offlineEnabled: () => boolean;
type Change = {
    id: number;
    completed: boolean;
};
export declare class WorkOfflineService {
    private readonly db;
    private readonly work;
    constructor(db: DataSource, work: WorkService);
    private ready;
    private own;
    private hash;
    private version;
    private snapshot;
    prepare(ids: number[], actor: WorkActor): Promise<{
        ownerId: number;
        ownerName: string;
        preparedAt: number;
        expiresAt: number;
        tasks: {
            id: number;
            title: any;
            status: any;
            progress: number;
            locked: boolean;
            dueDate: any;
            reviewerId: any;
            items: any;
            snapshotProof: string;
        }[];
    }>;
    sync(id: number, proof: string, changes: Change[], actor: WorkActor): Promise<{
        alreadyApplied: boolean;
        task: {
            id: number;
            title: any;
            status: any;
            progress: number;
            locked: boolean;
            dueDate: any;
            reviewerId: any;
            items: any;
            snapshotProof: string;
        };
    }>;
}
export {};
