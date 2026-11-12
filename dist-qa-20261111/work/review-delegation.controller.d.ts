import { ReviewDelegationService } from './review-delegation.service';
declare class DelegationDto {
    delegateId: number;
    fromDate: string;
    toDate: string;
    reason: string;
}
export declare class ReviewDelegationController {
    private readonly service;
    constructor(service: ReviewDelegationService);
    capabilities(): {
        enabled: boolean;
    };
    list(req: any): Promise<{
        items: any;
        people: any;
    }>;
    create(req: any, dto: DelegationDto): Promise<{
        id: number;
    }>;
    revoke(id: number, req: any): Promise<{
        revoked: boolean;
    }>;
}
export {};
