export declare class BranchesService {
    findAll(): {
        id: number;
        name: string;
    }[];
    findOne(id: number): {
        id: number;
        name: string;
    };
    create(dto: {
        name: string;
    }): {
        name: string;
        id: number;
    };
    update(id: number, dto: {
        name?: string;
    }): {
        name?: string;
        id: number;
    };
}
