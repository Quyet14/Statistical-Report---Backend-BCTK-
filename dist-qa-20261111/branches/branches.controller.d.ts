import { CreateBranchDto, UpdateBranchDto } from '../common/dto/organization.dto';
import { BranchesService } from './branches.service';
export declare class BranchesController {
    private readonly branchesService;
    constructor(branchesService: BranchesService);
    findAll(): {
        id: number;
        name: string;
    }[];
    findOne(id: string): {
        id: number;
        name: string;
    };
    create(dto: CreateBranchDto): {
        name: string;
        id: number;
    };
    update(id: string, dto: UpdateBranchDto): {
        name?: string;
        id: number;
    };
}
