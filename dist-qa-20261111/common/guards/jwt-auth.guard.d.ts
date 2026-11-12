import { CanActivate, ExecutionContext } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { UserEntity } from '../../users/entities/user.entity';
export type AuthenticatedUser = {
    id: number;
    sub: number;
    sessionId?: string;
    name: string;
    email: string;
    role: UserEntity['role'];
    departmentId: number | null;
};
export declare class JwtAuthGuard implements CanActivate {
    private readonly dataSource;
    constructor(dataSource: DataSource);
    canActivate(context: ExecutionContext): Promise<boolean>;
}
