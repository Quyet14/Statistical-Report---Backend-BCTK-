import { Repository } from 'typeorm';
import { DepartmentEntity } from './entities/department.entity';
export declare class DepartmentsService {
    private readonly departmentsRepository;
    constructor(departmentsRepository: Repository<DepartmentEntity>);
    findAll(): Promise<DepartmentEntity[]>;
    findOne(id: number): Promise<DepartmentEntity | null>;
    create(dto: {
        name: string;
        branchId?: number;
    }): Promise<DepartmentEntity>;
    update(id: number, dto: {
        name?: string;
        branchId?: number;
    }): Promise<DepartmentEntity | null>;
    remove(id: number): Promise<{
        deleted: boolean;
    }>;
}
