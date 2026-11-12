import { WorkCoordinationService } from './work-coordination.service';
declare class ReasonDto {
    reason: string;
}
declare class EstimateDto {
    minutes: number;
}
declare class TransferDto extends ReasonDto {
    receiverId: number;
}
declare class HandoffDto extends TransferDto {
    taskIds: number[];
}
declare class DecisionDto extends ReasonDto {
    action: string;
}
export declare class WorkCoordinationController {
    private readonly coordination;
    constructor(coordination: WorkCoordinationService);
    capabilities(): {
        enabled: boolean;
    };
    details(id: number, req: any): Promise<{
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
    estimate(id: number, dto: EstimateDto, req: any): Promise<{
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
    start(id: number, req: any): Promise<{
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
    stop(req: any): Promise<{
        stopped: boolean;
    }>;
    requestReturn(id: number, dto: ReasonDto, req: any): Promise<{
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
    resolveReturn(id: number, dto: ReasonDto, req: any): Promise<{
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
    transfer(id: number, dto: TransferDto, req: any): Promise<{
        transferred: boolean;
    }>;
    handoffs(req: any, page?: number): Promise<{
        items: any;
        total: number;
        page: number;
    }>;
    handoff(id: number, req: any): Promise<{
        id: any;
        items: {
            id: any;
            title: any;
            assignee: any;
            progress: number;
        }[];
    }>;
    createHandoff(dto: HandoffDto, req: any): Promise<{
        id: number;
        state: string;
    }>;
    decision(id: number, dto: DecisionDto, req: any): Promise<{
        id: number;
        state: string;
    }>;
}
export {};
