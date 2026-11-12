import { OnModuleInit } from '@nestjs/common';
import { Repository } from 'typeorm';
import { CreateUserDto } from './dto/create-user.dto';
import { UpdateUserDto } from './dto/update-user.dto';
import { UserEntity } from './entities/user.entity';
import type { AuthenticatedUser } from '../common/guards/jwt-auth.guard';
export declare class UsersService implements OnModuleInit {
    private readonly usersRepository;
    constructor(usersRepository: Repository<UserEntity>);
    onModuleInit(): Promise<void>;
    findAll(): Promise<UserEntity[]>;
    findVisible(viewer: AuthenticatedUser): Promise<any>;
    findManaged(viewer: AuthenticatedUser): Promise<UserEntity[]>;
    findVisibleOne(id: number, viewer: AuthenticatedUser): Promise<any>;
    updateInDepartment(id: number, dto: UpdateUserDto, viewer: AuthenticatedUser): Promise<UserEntity | null>;
    findOne(id: number): Promise<UserEntity | null>;
    findByEmail(email: string): Promise<UserEntity | null>;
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
    update(id: number, dto: UpdateUserDto): Promise<{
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
    updatePassword(email: string, newPassword: string): Promise<{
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
    updateInitialPassword(id: number, tokenVersion: number, newPassword: string): Promise<boolean>;
    remove(id: number): Promise<{
        deleted: boolean;
    }>;
}
