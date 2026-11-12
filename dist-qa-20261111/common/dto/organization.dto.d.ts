export declare class CreateBranchDto {
    name: string;
}
export declare class UpdateBranchDto {
    name?: string;
}
export declare class CreateDepartmentDto extends CreateBranchDto {
    branchId?: number;
}
export declare class UpdateDepartmentDto extends UpdateBranchDto {
    branchId?: number;
}
