import { WorkOfflineService } from './work-offline.service';
declare class SnapshotDto {
    taskIds: number[];
}
declare class ChangeDto {
    id: number;
    completed: boolean;
}
declare class SyncDto {
    snapshotProof: string;
    changes: ChangeDto[];
}
export declare class WorkOfflineController {
    private readonly service;
    constructor(service: WorkOfflineService);
    capabilities(): {
        enabled: boolean;
        maxTasks: number;
        retentionHours: number;
    };
    prepare(dto: SnapshotDto, req: any): Promise<{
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
    sync(id: number, dto: SyncDto, req: any): Promise<{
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
