import { StreamableFile } from '@nestjs/common';
import { TasksService } from './tasks.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { CreateChecklistItemDto } from './dto/create-checklist-item.dto';
import { UpdateChecklistItemDto } from './dto/update-checklist-item.dto';
import { TaskEvidenceService } from './task-evidence.service';
export declare class TasksController {
    private readonly tasksService;
    private readonly evidence;
    constructor(tasksService: TasksService, evidence: TaskEvidenceService);
    evidenceCapabilities(): {
        enabled: boolean;
        maxFileBytes: number;
    };
    listAttachments(id: number, req: any): Promise<any>;
    addAttachment(id: number, file: Express.Multer.File, req: any): Promise<{
        id: number;
        taskId: number;
        uploaderId: number;
        originalName: string;
        mimeType: string;
        byteSize: number;
    }>;
    downloadAttachment(id: number, attachmentId: number, req: any): Promise<StreamableFile>;
    deleteAttachment(id: number, attachmentId: number, req: any): Promise<{
        deleted: boolean;
    }>;
    findAll(req: any, assigneeId?: string): Promise<any[]>;
    getMyTasks(req: any): Promise<any[]>;
    findOne(id: string, req: any): Promise<any>;
    create(dto: CreateTaskDto, req: any): Promise<any>;
    update(id: string, dto: UpdateTaskDto, req: any): Promise<any>;
    remove(id: string, req: any): Promise<{
        deleted: boolean;
    }>;
    addChecklist(id: string, dto: CreateChecklistItemDto, req: any): Promise<any>;
    updateChecklist(id: string, itemId: string, dto: UpdateChecklistItemDto, req: any): Promise<any>;
}
