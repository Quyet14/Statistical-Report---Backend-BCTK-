"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.UsersService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("@nestjs/typeorm");
const bcrypt = __importStar(require("bcrypt"));
const typeorm_2 = require("typeorm");
const user_entity_1 = require("./entities/user.entity");
let UsersService = class UsersService {
    usersRepository;
    constructor(usersRepository) {
        this.usersRepository = usersRepository;
    }
    async onModuleInit() {
        const defaultUsers = [];
        for (const defaultUser of defaultUsers) {
            const existingUser = await this.findByEmail(defaultUser.email);
            if (!existingUser) {
                await this.usersRepository.save(this.usersRepository.create(defaultUser));
            }
        }
        const storedUsers = await this.usersRepository
            .createQueryBuilder('user')
            .addSelect('user.password')
            .getMany();
        for (const user of storedUsers) {
            if (user.password && !user.password.startsWith('$2')) {
                user.password = await bcrypt.hash(user.password, 12);
                await this.usersRepository.save(user);
            }
        }
    }
    findAll() {
        return this.usersRepository.find();
    }
    findVisible(viewer) {
        if (['admin', 'viewer'].includes(viewer.role))
            return this.findAll();
        if (viewer.role === 'leader') {
            if (viewer.departmentId == null)
                return Promise.resolve([]);
            return this.usersRepository.query('SELECT u.id,u.name,u.email,u.employeeCode,u.role,u.departmentId,u.isActive,u.createdAt FROM users u WHERE u.departmentId=? AND (u.id=? OR EXISTS(SELECT 1 FROM organization_members om JOIN organization_teams og ON og.id=om.teamId WHERE om.userId=u.id AND og.leaderId=? AND og.departmentId=u.departmentId AND og.active=true)) ORDER BY u.name', [viewer.departmentId, viewer.id, viewer.id]);
        }
        const where = viewer.role === 'manager' && viewer.departmentId != null
            ? { departmentId: viewer.departmentId }
            : { id: viewer.id };
        return this.usersRepository.find({ where, order: { name: 'ASC' } });
    }
    findManaged(viewer) {
        if (viewer.role === 'admin')
            return this.findAll();
        if (viewer.role !== 'manager')
            throw new common_1.ForbiddenException('Bạn không có quyền quản lý nhân viên');
        if (viewer.departmentId == null)
            return Promise.resolve([]);
        return this.usersRepository.find({
            where: process.env.ORGANIZATION_ENABLED === 'true'
                ? [
                    { departmentId: viewer.departmentId, role: 'staff' },
                    { departmentId: viewer.departmentId, role: 'leader' },
                ]
                : { departmentId: viewer.departmentId, role: 'staff' },
            order: { name: 'ASC' },
        });
    }
    async findVisibleOne(id, viewer) {
        if (viewer.role === 'leader') {
            const rows = await this.findVisible(viewer);
            const visible = rows.find((u) => u.id === id);
            if (!visible)
                throw new common_1.ForbiddenException('Tài khoản không thuộc nhóm');
            return visible;
        }
        const user = await this.findOne(id);
        if (!user)
            throw new common_1.NotFoundException('Không tìm thấy tài khoản');
        if (['admin', 'viewer'].includes(viewer.role) ||
            viewer.id === id ||
            (viewer.role === 'manager' &&
                viewer.departmentId != null &&
                user.departmentId != null &&
                Number(user.departmentId) === Number(viewer.departmentId)))
            return user;
        throw new common_1.ForbiddenException('Bạn không có quyền xem tài khoản này');
    }
    async updateInDepartment(id, dto, viewer) {
        if (viewer.role !== 'manager' || viewer.departmentId == null)
            throw new common_1.ForbiddenException('Bạn không có quyền quản lý tài khoản này');
        if (!dto || typeof dto !== 'object' || Array.isArray(dto))
            throw new common_1.BadRequestException('Invalid update');
        const keys = Object.keys(dto).filter((key) => dto[key] !== undefined);
        if (keys.some((key) => !['name', 'email', 'isActive'].includes(key)))
            throw new common_1.ForbiddenException('Trưởng khoa chỉ được sửa họ tên, email và trạng thái nhân viên');
        if (!keys.length)
            throw new common_1.BadRequestException('Chưa có thông tin cập nhật');
        if (keys.includes('name') &&
            (typeof dto.name !== 'string' || !dto.name.trim()))
            throw new common_1.BadRequestException('Họ tên không hợp lệ');
        if (keys.includes('email') &&
            (typeof dto.email !== 'string' ||
                !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(dto.email)))
            throw new common_1.BadRequestException('Email không hợp lệ');
        if (keys.includes('isActive') && typeof dto.isActive !== 'boolean')
            throw new common_1.BadRequestException('Trạng thái tài khoản không hợp lệ');
        const scope = {
            id,
            departmentId: viewer.departmentId,
            role: 'staff',
        };
        if (process.env.ORGANIZATION_ENABLED === 'true') {
            const target = await this.usersRepository.findOneBy({
                id,
                departmentId: viewer.departmentId,
            });
            if (target?.role === 'leader')
                scope.role = 'leader';
        }
        const user = await this.usersRepository.findOneBy(scope);
        if (!user || user.id === viewer.id)
            throw new common_1.ForbiddenException('Chỉ được quản lý nhân viên thuộc khoa/phòng của mình');
        const updates = {};
        if (dto.name !== undefined)
            updates.name = dto.name.trim();
        if (dto.email !== undefined) {
            const email = dto.email.trim().toLowerCase();
            const existing = await this.usersRepository.findOneBy({ email });
            if (existing && existing.id !== id)
                throw new common_1.ConflictException('Email đã tồn tại');
            updates.email = email;
        }
        if (dto.isActive !== undefined)
            updates.isActive = dto.isActive;
        if (dto.isActive === false)
            updates.tokenVersion = () => 'COALESCE(tokenVersion, 0) + 1';
        const result = await this.usersRepository.update(scope, updates);
        if (!result.affected)
            throw new common_1.ForbiddenException('Tài khoản không còn thuộc phạm vi quản lý');
        return this.usersRepository.findOneBy(scope);
    }
    findOne(id) {
        return this.usersRepository.findOneBy({ id });
    }
    findByEmail(email) {
        return this.usersRepository
            .createQueryBuilder('user')
            .addSelect('user.password')
            .where('LOWER(user.email) = LOWER(:email)', { email })
            .getOne();
    }
    async create(dto) {
        if (['leader', 'viewer'].includes(dto.role ?? '') &&
            process.env.ORGANIZATION_ENABLED !== 'true')
            throw new common_1.BadRequestException('Cần cập nhật cơ cấu tổ chức');
        if (await this.findByEmail(dto.email)) {
            throw new common_1.ConflictException('Email đã tồn tại');
        }
        const employeeCode = dto.employeeCode?.trim().toUpperCase();
        if (employeeCode &&
            (await this.usersRepository.findOneBy({ employeeCode })))
            throw new common_1.ConflictException('Mã nhân viên đã tồn tại');
        const newUser = this.usersRepository.create({
            name: dto.name,
            email: dto.email.toLowerCase(),
            employeeCode: employeeCode || null,
            password: await bcrypt.hash(dto.password, 12),
            role: dto.role ?? 'staff',
            branchId: dto.branchId,
            departmentId: dto.departmentId,
        });
        const saved = await this.usersRepository.save(newUser);
        const { password: _password, ...safeUser } = saved;
        return safeUser;
    }
    async update(id, dto) {
        if (['leader', 'viewer'].includes(dto.role ?? '') &&
            process.env.ORGANIZATION_ENABLED !== 'true')
            throw new common_1.BadRequestException('Cần cập nhật cơ cấu tổ chức');
        const user = await this.findOne(id);
        if (!user)
            return null;
        if (dto.email && dto.email.toLowerCase() !== user.email.toLowerCase()) {
            const existingUser = await this.findByEmail(dto.email);
            if (existingUser)
                throw new common_1.ConflictException('Email đã tồn tại');
        }
        if (dto.employeeCode !== undefined) {
            const employeeCode = dto.employeeCode?.trim().toUpperCase() ?? '';
            if (employeeCode) {
                const existingUser = await this.usersRepository.findOneBy({
                    employeeCode,
                });
                if (existingUser && existingUser.id !== id)
                    throw new common_1.ConflictException('Mã nhân viên đã tồn tại');
            }
            dto.employeeCode = employeeCode || null;
        }
        Object.assign(user, Object.fromEntries(Object.entries(dto).filter(([, value]) => value !== undefined)), dto.email ? { email: dto.email.toLowerCase() } : {}, dto.password ? { password: await bcrypt.hash(dto.password, 12) } : {});
        if (dto.password || dto.isActive === false)
            user.tokenVersion = (user.tokenVersion ?? 0) + 1;
        const saved = await this.usersRepository.save(user);
        const { password: _password, ...safeUser } = saved;
        return safeUser;
    }
    async updatePassword(email, newPassword) {
        const user = await this.findByEmail(email);
        if (!user)
            return null;
        user.password = await bcrypt.hash(newPassword, 12);
        user.tokenVersion = (user.tokenVersion ?? 0) + 1;
        user.mustChangePassword = false;
        const saved = await this.usersRepository.save(user);
        const { password: _password, ...safeUser } = saved;
        return safeUser;
    }
    async updateInitialPassword(id, tokenVersion, newPassword) {
        const result = await this.usersRepository.update({ id, tokenVersion, mustChangePassword: true }, {
            password: await bcrypt.hash(newPassword, 12),
            mustChangePassword: false,
            tokenVersion: () => 'COALESCE(tokenVersion, 0) + 1',
        });
        return result.affected === 1;
    }
    async remove(id) {
        const result = await this.usersRepository.delete(id);
        return { deleted: result.affected === 1 };
    }
};
exports.UsersService = UsersService;
exports.UsersService = UsersService = __decorate([
    (0, common_1.Injectable)(),
    __param(0, (0, typeorm_1.InjectRepository)(user_entity_1.UserEntity)),
    __metadata("design:paramtypes", [typeorm_2.Repository])
], UsersService);
//# sourceMappingURL=users.service.js.map