import { DataSource } from 'typeorm';
import { WorkService } from '../work/work.service';
import type { WorkActor } from '../work/work-policy';
export declare class TaskEvidenceService {
    private readonly db;
    private readonly work;
    constructor(db: DataSource, work: WorkService);
    enabled(): boolean;
    capabilities(): {
        enabled: boolean;
        maxFileBytes: number;
    };
    list(taskId: number, actor: WorkActor): Promise<any>;
    add(taskId: number, file: Express.Multer.File, actor: WorkActor): Promise<{
        id: number;
        taskId: number;
        uploaderId: number;
        originalName: string;
        mimeType: string;
        byteSize: number;
    }>;
    download(taskId: number, evidenceId: number, actor: WorkActor): Promise<{
        stream: import("fs").ReadStream;
        filename: string;
        mimeType: string;
    }>;
    remove(taskId: number, evidenceId: number, actor: WorkActor): Promise<{
        deleted: boolean;
    }>;
    private requireEnabled;
    private detectType;
    private safeName;
}
