export declare class UpdateUserDto {
    name?: string;
    email?: string;
    employeeCode?: string | null;
    password?: string;
    role?: 'admin' | 'manager' | 'staff' | 'leader' | 'viewer';
    branchId?: number;
    departmentId?: number;
    isActive?: boolean;
}
