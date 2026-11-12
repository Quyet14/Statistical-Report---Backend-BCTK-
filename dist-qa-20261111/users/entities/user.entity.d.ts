export declare class UserEntity {
    id: number;
    name: string;
    email: string;
    employeeCode?: string | null;
    password?: string;
    role: 'admin' | 'manager' | 'staff' | 'leader' | 'viewer';
    branchId?: number;
    departmentId?: number;
    isActive: boolean;
    tokenVersion: number;
    mustChangePassword: boolean;
    createdAt?: Date;
    hashPassword(): Promise<void>;
}
