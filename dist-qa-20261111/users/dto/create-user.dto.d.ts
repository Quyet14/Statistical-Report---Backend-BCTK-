export declare class CreateUserDto {
    name: string;
    email: string;
    employeeCode?: string;
    password: string;
    role?: 'admin' | 'manager' | 'staff' | 'leader' | 'viewer';
    branchId?: number;
    departmentId?: number;
}
