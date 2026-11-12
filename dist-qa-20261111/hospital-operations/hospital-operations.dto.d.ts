export declare class CreateDepartmentRequestDto {
    sourceDepartmentId?: number;
    targetDepartmentId: number;
    assigneeId: number;
    title: string;
    description?: string;
    dueDate: string;
    priority?: string;
}
export declare class RequestStatusDto {
    status: string;
    note?: string;
}
export declare class CreateIncidentDto {
    taskId: number;
    checklistItemId: number;
    assigneeId: number;
    title: string;
    description: string;
    severity: string;
    dueDate: string;
}
export declare class IncidentStatusDto {
    status: string;
    resolutionNote?: string;
}
export declare class EquipmentDto {
    departmentId: number;
    assigneeId: number;
    assetCode: string;
    name: string;
    location?: string;
    checklist: string[];
    inspectionCadence: string;
    nextInspectionDate: string;
    maintenanceCadence?: string;
    nextMaintenanceDate?: string;
    active?: boolean;
}
export declare class InspectionResultDto {
    itemIndex: number;
    passed: boolean;
    note?: string;
}
export declare class CreateInspectionDto {
    results: InspectionResultDto[];
    notes?: string;
}
export declare class EquipmentMaintenanceDto {
    notes: string;
}
