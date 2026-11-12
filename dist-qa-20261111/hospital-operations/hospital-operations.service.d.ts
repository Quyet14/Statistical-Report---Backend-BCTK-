import { DataSource } from 'typeorm';
import type { AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import { WorkService } from '../work/work.service';
import { CreateDepartmentRequestDto, CreateIncidentDto, CreateInspectionDto, EquipmentDto, EquipmentMaintenanceDto, IncidentStatusDto, RequestStatusDto } from './hospital-operations.dto';
type Actor = AuthenticatedUser;
type ListQuery = {
    page?: string | number;
    limit?: string | number;
    status?: string;
    search?: string;
};
export declare class HospitalOperationsService {
    private readonly db;
    private readonly work;
    constructor(db: DataSource, work: WorkService);
    capabilities(): {
        enabled: boolean;
    };
    private ready;
    private requireDepartment;
    private activeUser;
    private audit;
    private pageQuery;
    departments(): Promise<any>;
    recipients(actor: Actor, departmentId: number): Promise<any>;
    requests(actor: Actor, query?: ListQuery): Promise<{
        items: any;
        total: number;
        page: number;
        limit: number;
    }>;
    createRequest(actor: Actor, dto: CreateDepartmentRequestDto): Promise<any>;
    private requestById;
    updateRequest(actor: Actor, id: number, dto: RequestStatusDto): Promise<any>;
    incidents(actor: Actor, query?: ListQuery): Promise<{
        items: any;
        total: number;
        page: number;
        limit: number;
    }>;
    createIncident(actor: Actor, dto: CreateIncidentDto): Promise<any>;
    private incidentById;
    updateIncident(actor: Actor, id: number, dto: IncidentStatusDto): Promise<any>;
    equipment(actor: Actor, query?: ListQuery): Promise<{
        items: any;
        total: number;
        page: number;
        limit: number;
    }>;
    saveEquipment(actor: Actor, id: number | undefined, dto: EquipmentDto): Promise<any>;
    private equipmentById;
    private canAccessEquipment;
    equipmentByQr(actor: Actor, code: string): Promise<any>;
    inspectEquipment(actor: Actor, id: number, dto: CreateInspectionDto): Promise<{
        id: number;
        assetId: number;
        result: string;
        nextInspectionDate: string;
    }>;
    maintainEquipment(actor: Actor, id: number, dto: EquipmentMaintenanceDto): Promise<{
        id: number;
        assetId: number;
        dueDate: string;
        nextMaintenanceDate: string;
    }>;
}
export {};
