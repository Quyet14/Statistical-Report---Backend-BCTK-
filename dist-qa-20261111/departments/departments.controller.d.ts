import { CreateDepartmentDto, UpdateDepartmentDto } from '../common/dto/organization.dto';
import { DepartmentsService } from './departments.service';
export declare class DepartmentsController {
    private readonly departmentsService;
    constructor(departmentsService: DepartmentsService);
    findAll(): Promise<import("./entities/department.entity").DepartmentEntity[]>;
    findOne(id: string): Promise<import("./entities/department.entity").DepartmentEntity | null>;
    create(dto: CreateDepartmentDto): Promise<import("./entities/department.entity").DepartmentEntity>;
    update(id: string, dto: UpdateDepartmentDto): Promise<import("./entities/department.entity").DepartmentEntity | null>;
    remove(id: string): Promise<{
        deleted: boolean;
    }>;
}
