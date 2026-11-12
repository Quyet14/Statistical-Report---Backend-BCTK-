import { DataSource } from 'typeorm';
import { WorkService } from './work.service';
import { WorkActor } from './work-policy';
export declare class WorkCoordinationService {
    private readonly db;
    private readonly work;
    constructor(db: DataSource, work: WorkService);
    private ready;
    private manage;
    private writable;
    private reason;
    private ids;
    private tx;
    private audit;
    details(id: number, actor: WorkActor): Promise<{
        estimateMinutes: number;
        totalSeconds: any;
        activeTimer: any;
        activeTimers: any;
        entries: any;
        returnRequestedBy: any;
        returnReason: any;
        canManage: boolean;
        canStart: boolean;
        canReturn: boolean;
        canWithdraw: boolean;
        canTransfer: boolean;
    }>;
    estimate(id: number, minutes: number, actor: WorkActor): Promise<{
        estimateMinutes: number;
        totalSeconds: any;
        activeTimer: any;
        activeTimers: any;
        entries: any;
        returnRequestedBy: any;
        returnReason: any;
        canManage: boolean;
        canStart: boolean;
        canReturn: boolean;
        canWithdraw: boolean;
        canTransfer: boolean;
    }>;
    start(id: number, actor: WorkActor): Promise<{
        estimateMinutes: number;
        totalSeconds: any;
        activeTimer: any;
        activeTimers: any;
        entries: any;
        returnRequestedBy: any;
        returnReason: any;
        canManage: boolean;
        canStart: boolean;
        canReturn: boolean;
        canWithdraw: boolean;
        canTransfer: boolean;
    }>;
    stop(actor: WorkActor): Promise<{
        stopped: boolean;
    }>;
    requestReturn(id: number, reason: string, actor: WorkActor): Promise<{
        estimateMinutes: number;
        totalSeconds: any;
        activeTimer: any;
        activeTimers: any;
        entries: any;
        returnRequestedBy: any;
        returnReason: any;
        canManage: boolean;
        canStart: boolean;
        canReturn: boolean;
        canWithdraw: boolean;
        canTransfer: boolean;
    }>;
    resolveReturn(id: number, reason: string, actor: WorkActor): Promise<{
        estimateMinutes: number;
        totalSeconds: any;
        activeTimer: any;
        activeTimers: any;
        entries: any;
        returnRequestedBy: any;
        returnReason: any;
        canManage: boolean;
        canStart: boolean;
        canReturn: boolean;
        canWithdraw: boolean;
        canTransfer: boolean;
    }>;
    private validateTransfer;
    private move;
    transfer(id: number, receiverId: number, reason: string, actor: WorkActor): Promise<{
        transferred: boolean;
    }>;
    createHandoff(taskIds: number[], receiverId: number, reason: string, actor: WorkActor): Promise<{
        id: number;
        state: string;
    }>;
    handoffs(actor: WorkActor, page?: number): Promise<{
        items: any;
        total: number;
        page: number;
    }>;
    private proposal;
    private proposer;
    handoffDetail(id: number, actor: WorkActor): Promise<{
        id: any;
        items: {
            id: any;
            title: any;
            assignee: any;
            progress: number;
        }[];
    }>;
    decideHandoff(id: number, action: string, reason: string, actor: WorkActor): Promise<{
        id: number;
        state: string;
    }>;
}
