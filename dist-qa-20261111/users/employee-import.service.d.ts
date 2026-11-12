import { DataSource } from 'typeorm';
import type { AuthenticatedUser } from '../common/guards/jwt-auth.guard';
type ImportError = {
    row: number;
    message: string;
};
export declare class EmployeeImportService {
    private readonly db;
    constructor(db: DataSource);
    capabilities(): {
        enabled: boolean;
    };
    preview(buffer: Buffer): Promise<{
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
        errors: ImportError[];
    }>;
    commit(buffer: Buffer, password: string, actor: AuthenticatedUser): Promise<{
        importedCount: number;
    }>;
    private ready;
    private validate;
    private readRole;
    private resolveNamedId;
    private addInFileDuplicates;
}
export {};
