import { OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import { AdvancedKind, SaveAdvancedRecordDto } from './advanced-operations.dto';
type Payload = Record<string, unknown>;
export declare function validateAdvancedPayload(kind: AdvancedKind, payload: Payload): Payload;
export declare class AdvancedOperationsService implements OnModuleInit, OnModuleDestroy {
    private readonly db;
    private automationInterval?;
    constructor(db: DataSource);
    onModuleInit(): void;
    private runScheduledJobs;
    onModuleDestroy(): void;
    private cancelFutureShiftTasks;
    private generateShiftTasks;
    capabilities(): {
        enabled: boolean;
        kinds: ("shift" | "sop" | "training" | "inspection" | "okr" | "automation" | "survey")[];
        integrations: {
            his: boolean;
            sso: boolean;
            ldap: boolean;
            zalo: boolean;
            telegram: boolean;
            email: boolean;
            webhook: boolean;
            ai: boolean;
        };
        automationExecution: boolean;
        shiftTaskGeneration: boolean;
        surveyResponsesIdentified: boolean;
    };
    private ready;
    private ensureDepartment;
    private record;
    private audit;
    list(actor: AuthenticatedUser, kind?: string): Promise<any>;
    save(id: number | undefined, actor: AuthenticatedUser, dto: SaveAdvancedRecordDto): Promise<{
        generatedTasks?: number | undefined;
        id: number;
        departmentId: number;
        kind: AdvancedKind;
        title: string;
        titleEn?: string | null;
        ownerId: number | null;
        createdById: number;
        description: string | null;
        descriptionEn?: string | null;
        status: string;
        version: number;
        payload: Payload;
    }>;
    updateStatus(id: number, actor: AuthenticatedUser, status: string): Promise<{
        id: number;
        status: string;
        generatedTasks: number;
    }>;
    versions(id: number, actor: AuthenticatedUser): Promise<any>;
    shiftTasks(id: number, actor: AuthenticatedUser): Promise<{
        startsAt: string;
        endsAt: string;
        taskId: number;
        status: string;
        taskTitle: string;
        dueDate: string;
        taskStatus: string;
    }[]>;
    acknowledgements(id: number, actor: AuthenticatedUser): Promise<{
        recordId: number;
        version: number;
        users: {
            userId: number;
            name: string;
            role: string;
            acknowledgedAt: string | null;
        }[];
    }>;
    automationRuns(id: number, actor: AuthenticatedUser): Promise<{
        id: number;
        ruleId: number;
        status: string;
        evaluatedTaskCount: number;
        notificationsCreated: number;
        errorCode: string | null;
        startedAt: string;
        completedAt: string;
        durationMs: number;
    }[]>;
    runAutomationRules(): Promise<{
        evaluated: any;
        notified: number;
    }>;
    generateTrainingAlerts(): Promise<{
        alerted: number;
    }>;
    alerts(actor: AuthenticatedUser): Promise<any>;
    markAlertAsRead(id: number, actor: AuthenticatedUser): Promise<{
        id: number;
        read: boolean;
    }>;
    acknowledge(id: number, actor: AuthenticatedUser): Promise<{
        recordId: number;
        version: number;
        acknowledgedAt: any;
    }>;
    submitSurveyResponse(id: number, actor: AuthenticatedUser, answers: Payload): Promise<{
        submitted: boolean;
    }>;
    surveyResponses(id: number, actor: AuthenticatedUser): Promise<any>;
}
export {};
