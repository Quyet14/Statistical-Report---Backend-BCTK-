import { UsersService } from './users.service';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import type { AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import { EmployeeImportService } from './employee-import.service';
import { ImportEmployeesDto } from './dto/import-employees.dto';
export declare class UsersController {
    private readonly usersService;
    private readonly employeeImport;
    constructor(usersService: UsersService, employeeImport: EmployeeImportService);
    previewImport(file: Express.Multer.File): Promise<{
        totalRows: number;
        valid: boolean;
        rows: {
            name: string;
            email: string;
            employeeCode: string;
            role: "manager" | "staff" | "leader" | "viewer";
            departmentId: number;
            branchId: number | null;
            rowNumber: number;
        }[];
        errors: {
            row: number;
            message: string;
        }[];
    }>;
    importCapabilities(): {
        enabled: boolean;
    };
    commitImport(file: Express.Multer.File, dto: ImportEmployeesDto, req: {
        user: AuthenticatedUser;
    }): Promise<{
        importedCount: number;
    }>;
    findAll(req: {
        user: AuthenticatedUser;
    }): Promise<any>;
    findManaged(req: {
        user: AuthenticatedUser;
    }): Promise<import("./entities/user.entity").UserEntity[]>;
    findOne(id: number, req: {
        user: AuthenticatedUser;
    }): Promise<any>;
    create(dto: CreateUserDto): Promise<{
        id: number;
        name: string;
        email: string;
        employeeCode?: string | null;
        role: "admin" | "manager" | "staff" | "leader" | "viewer";
        branchId?: number;
        departmentId?: number;
        isActive: boolean;
        tokenVersion: number;
        mustChangePassword: boolean;
        createdAt?: Date;
    }>;
    update(id: number, dto: UpdateUserDto, req: {
        user: AuthenticatedUser;
    }): Promise<{
        id: number;
        name: string;
        email: string;
        employeeCode?: string | null;
        role: "admin" | "manager" | "staff" | "leader" | "viewer";
        branchId?: number;
        departmentId?: number;
        isActive: boolean;
        tokenVersion: number;
        mustChangePassword: boolean;
        createdAt?: Date;
    } | null>;
    remove(id: string): Promise<{
        deleted: boolean;
    }>;
}
