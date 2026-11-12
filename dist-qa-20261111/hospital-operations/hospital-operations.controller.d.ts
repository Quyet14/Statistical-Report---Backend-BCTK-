import type { AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import { HospitalOperationsService } from './hospital-operations.service';
import { CreateDepartmentRequestDto, CreateIncidentDto, CreateInspectionDto, EquipmentMaintenanceDto, EquipmentDto, IncidentStatusDto, RequestStatusDto } from './hospital-operations.dto';
type AuthenticatedRequest = {
    user: AuthenticatedUser;
};
type ListQuery = {
    page?: string;
    limit?: string;
    status?: string;
    search?: string;
};
export declare class HospitalOperationsController {
    private readonly operations;
    constructor(operations: HospitalOperationsService);
    capabilities(): {
        enabled: boolean;
    };
    departments(): Promise<any>;
    recipients(req: AuthenticatedRequest, departmentId: string): Promise<any>;
    requests(req: AuthenticatedRequest, query: ListQuery): Promise<{
        items: any;
        total: number;
        page: number;
        limit: number;
    }>;
    createRequest(req: AuthenticatedRequest, dto: CreateDepartmentRequestDto): Promise<any>;
    updateRequest(req: AuthenticatedRequest, id: number, dto: RequestStatusDto): Promise<any>;
    incidents(req: AuthenticatedRequest, query: ListQuery): Promise<{
        items: any;
        total: number;
        page: number;
        limit: number;
    }>;
    createIncident(req: AuthenticatedRequest, dto: CreateIncidentDto): Promise<any>;
    updateIncident(req: AuthenticatedRequest, id: number, dto: IncidentStatusDto): Promise<any>;
    equipment(req: AuthenticatedRequest, query: ListQuery): Promise<{
        items: any;
        total: number;
        page: number;
        limit: number;
    }>;
    createEquipment(req: AuthenticatedRequest, dto: EquipmentDto): Promise<any>;
    updateEquipment(req: AuthenticatedRequest, id: number, dto: EquipmentDto): Promise<any>;
    equipmentByQr(req: AuthenticatedRequest, code: string): Promise<any>;
    inspectEquipment(req: AuthenticatedRequest, id: number, dto: CreateInspectionDto): Promise<{
        id: number;
        assetId: number;
        result: string;
        nextInspectionDate: string;
    }>;
    maintainEquipment(req: AuthenticatedRequest, id: number, dto: EquipmentMaintenanceDto): Promise<{
        id: number;
        assetId: number;
        dueDate: string;
        nextMaintenanceDate: string;
    }>;
}
export {};
