import { TaskDependenciesService } from './task-dependencies.service';
export declare class DependenciesDto {
    dependencyIds: number[];
}
export declare class TaskDependenciesController {
    private readonly dependencies;
    constructor(dependencies: TaskDependenciesService);
    capabilities(): {
        enabled: boolean;
    };
    get(id: number, req: any): Promise<{
        items: any;
        blocked: any;
        canEdit: boolean;
    }>;
    save(id: number, dto: DependenciesDto, req: any): Promise<{
        items: any;
        blocked: any;
        canEdit: boolean;
    }>;
}
