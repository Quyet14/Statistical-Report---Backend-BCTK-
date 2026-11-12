import type { AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import { SaveAdvancedRecordDto, SubmitSurveyResponseDto } from './advanced-operations.dto';
import { AdvancedOperationsService } from './advanced-operations.service';
export declare class AdvancedOperationsController {
    private readonly operations;
    constructor(operations: AdvancedOperationsService);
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
    alerts(req: {
        user: AuthenticatedUser;
    }): Promise<any>;
    markAlertAsRead(id: number, req: {
        user: AuthenticatedUser;
    }): Promise<{
        id: number;
        read: boolean;
    }>;
    list(req: {
        user: AuthenticatedUser;
    }, kind?: string): Promise<any>;
    create(req: {
        user: AuthenticatedUser;
    }, dto: SaveAdvancedRecordDto): Promise<{
        generatedTasks?: number | undefined;
        id: number;
        departmentId: number;
        kind: import("./advanced-operations.dto").AdvancedKind;
        title: string;
        titleEn?: string | null;
        ownerId: number | null;
        createdById: number;
        description: string | null;
        descriptionEn?: string | null;
        status: string;
        version: number;
        payload: {
            [x: string]: unknown;
        };
    }>;
    update(id: number, req: {
        user: AuthenticatedUser;
    }, dto: SaveAdvancedRecordDto): Promise<{
        generatedTasks?: number | undefined;
        id: number;
        departmentId: number;
        kind: import("./advanced-operations.dto").AdvancedKind;
        title: string;
        titleEn?: string | null;
        ownerId: number | null;
        createdById: number;
        description: string | null;
        descriptionEn?: string | null;
        status: string;
        version: number;
        payload: {
            [x: string]: unknown;
        };
    }>;
    updateStatus(id: number, req: {
        user: AuthenticatedUser;
    }, status: string): Promise<{
        id: number;
        status: string;
        generatedTasks: number;
    }>;
    versions(id: number, req: {
        user: AuthenticatedUser;
    }): Promise<any>;
    automationRuns(id: number, req: {
        user: AuthenticatedUser;
    }): Promise<{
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
    shiftTasks(id: number, req: {
        user: AuthenticatedUser;
    }): Promise<{
        startsAt: string;
        endsAt: string;
        taskId: number;
        status: string;
        taskTitle: string;
        dueDate: string;
        taskStatus: string;
    }[]>;
    acknowledgements(id: number, req: {
        user: AuthenticatedUser;
    }): Promise<{
        recordId: number;
        version: number;
        users: {
            userId: number;
            name: string;
            role: string;
            acknowledgedAt: string | null;
        }[];
    }>;
    acknowledge(id: number, req: {
        user: AuthenticatedUser;
    }): Promise<{
        recordId: number;
        version: number;
        acknowledgedAt: any;
    }>;
    submitSurveyResponse(id: number, req: {
        user: AuthenticatedUser;
    }, dto: SubmitSurveyResponseDto): Promise<{
        submitted: boolean;
    }>;
    surveyResponses(id: number, req: {
        user: AuthenticatedUser;
    }): Promise<any>;
}
