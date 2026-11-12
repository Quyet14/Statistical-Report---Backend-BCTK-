import { OrganizationService } from './organization.service';
declare class MemberDto {
    userId: number;
    position?: string;
}
declare class TeamDto {
    name: string;
    departmentId: number;
    leaderId: number;
    active?: boolean;
    members: MemberDto[];
}
export declare class OrganizationController {
    private readonly organization;
    constructor(organization: OrganizationService);
    tree(req: any): Promise<{
        branches: any;
        departments: any;
        people: any;
        teams: any;
    }>;
    create(dto: TeamDto, req: any): Promise<{
        id: number;
    }>;
    update(id: number, dto: TeamDto, req: any): Promise<{
        id: number;
    }>;
}
export {};
