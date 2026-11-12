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
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.EmployeeImportService = void 0;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const bcrypt = __importStar(require("bcrypt"));
const exceljs_1 = __importDefault(require("exceljs"));
const MAX_ROWS = 500;
const MAX_FILE_BYTES = 2 * 1024 * 1024;
const HEADER_ALIASES = {
    name: 'name',
    hoten: 'name',
    employeecode: 'employeeCode',
    manhanvien: 'employeeCode',
    email: 'email',
    role: 'role',
    vaitro: 'role',
    department: 'department',
    departmentid: 'department',
    khoaphong: 'department',
    branch: 'branch',
    branchid: 'branch',
    chinhanh: 'branch',
};
function normalize(value) {
    return value
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
}
function cellText(value) {
    if (value == null)
        return '';
    if (typeof value === 'string' || typeof value === 'number')
        return String(value).trim();
    if (typeof value === 'object' && 'formula' in value)
        throw new Error('Không chấp nhận ô có công thức');
    if (typeof value === 'object' && 'richText' in value)
        return value.richText
            .map((item) => item.text)
            .join('')
            .trim();
    if (typeof value === 'object' && 'text' in value)
        return String(value.text).trim();
    return '';
}
let EmployeeImportService = class EmployeeImportService {
    db;
    constructor(db) {
        this.db = db;
    }
    capabilities() {
        return {
            enabled: process.env.EMPLOYEE_IMPORT_ENABLED === 'true' &&
                process.env.ORGANIZATION_ENABLED === 'true',
        };
    }
    async preview(buffer) {
        this.ready();
        const result = await this.validate(buffer);
        return {
            totalRows: result.rows.length,
            valid: result.errors.length === 0,
            rows: result.rows.map(({ rowNumber, ...row }) => ({
                rowNumber,
                ...row,
            })),
            errors: result.errors,
        };
    }
    async commit(buffer, password, actor) {
        this.ready();
        if (password.length < 12)
            throw new common_1.BadRequestException('Mật khẩu khởi tạo dùng chung phải có ít nhất 12 ký tự');
        if (process.env.ORGANIZATION_ENABLED !== 'true')
            throw new common_1.BadRequestException('Cần cập nhật cơ cấu tổ chức');
        const passwordHash = await bcrypt.hash(password, 12);
        try {
            return await this.db.transaction(async (manager) => {
                const { rows, errors } = await this.validate(buffer, manager);
                if (errors.length)
                    throw new common_1.BadRequestException({
                        message: 'File có lỗi; chưa có tài khoản nào được tạo',
                        errors,
                    });
                for (const row of rows) {
                    const inserted = await manager.query('INSERT INTO users(name,email,employeeCode,password,role,branchId,departmentId,isActive,tokenVersion,mustChangePassword) VALUES(?,?,?,?,?,?,?,?,0,true)', [
                        row.name,
                        row.email,
                        row.employeeCode,
                        passwordHash,
                        row.role,
                        row.branchId,
                        row.departmentId,
                        true,
                    ]);
                    await manager.query('INSERT INTO audit_events(actorId,actorName,departmentId,entityType,entityId,action,summary,beforeData,afterData) VALUES(?,?,?,?,?,?,?,?,?)', [
                        actor.id,
                        actor.name ?? `Tài khoản ${actor.id}`,
                        row.departmentId,
                        'user',
                        Number(inserted.insertId),
                        'employee.import',
                        `Import nhân viên ${row.employeeCode}`,
                        null,
                        JSON.stringify({
                            email: row.email,
                            employeeCode: row.employeeCode,
                            role: row.role,
                            departmentId: row.departmentId,
                            branchId: row.branchId,
                        }),
                    ]);
                }
                return { importedCount: rows.length };
            });
        }
        catch (error) {
            if (error instanceof common_1.BadRequestException)
                throw error;
            if (error?.code === 'ER_DUP_ENTRY')
                throw new common_1.ConflictException('Dữ liệu vừa thay đổi hoặc mã/email đã tồn tại; chưa có tài khoản nào được tạo');
            throw error;
        }
    }
    ready() {
        if (process.env.EMPLOYEE_IMPORT_ENABLED !== 'true' ||
            process.env.ORGANIZATION_ENABLED !== 'true')
            throw new common_1.ServiceUnavailableException('Import nhân sự chưa được bật hoặc cơ cấu tổ chức chưa sẵn sàng');
    }
    async validate(buffer, manager) {
        if (!buffer?.length || buffer.length > MAX_FILE_BYTES)
            throw new common_1.BadRequestException('File Excel phải nhỏ hơn hoặc bằng 2 MB');
        if (buffer[0] !== 0x50 || buffer[1] !== 0x4b)
            throw new common_1.BadRequestException('Chỉ chấp nhận file Excel .xlsx hợp lệ');
        const workbook = new exceljs_1.default.Workbook();
        try {
            const excelBuffer = new ArrayBuffer(buffer.byteLength);
            new Uint8Array(excelBuffer).set(buffer);
            await workbook.xlsx.load(excelBuffer);
        }
        catch {
            throw new common_1.BadRequestException('Không đọc được file Excel .xlsx');
        }
        const sheet = workbook.worksheets[0];
        if (!sheet || sheet.rowCount < 1)
            throw new common_1.BadRequestException('File Excel chưa có trang tính dữ liệu');
        if (sheet.rowCount > MAX_ROWS + 1)
            throw new common_1.BadRequestException(`Mỗi file tối đa ${MAX_ROWS} nhân viên`);
        const headerIndexes = new Map();
        try {
            sheet.getRow(1).eachCell((cell, column) => {
                const key = HEADER_ALIASES[normalize(cellText(cell.value))];
                if (key && !headerIndexes.has(key))
                    headerIndexes.set(key, column);
            });
        }
        catch {
            throw new common_1.BadRequestException('Tiêu đề Excel không hợp lệ');
        }
        const requiredHeaders = ['name', 'email', 'employeeCode', 'department'];
        const missingHeaders = requiredHeaders.filter((key) => !headerIndexes.has(key));
        if (missingHeaders.length)
            throw new common_1.BadRequestException(`Thiếu cột bắt buộc: ${missingHeaders.join(', ')}`);
        const rows = [];
        const errors = [];
        for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
            const excelRow = sheet.getRow(rowNumber);
            try {
                const values = new Map();
                for (const [key, column] of headerIndexes)
                    values.set(key, cellText(excelRow.getCell(column).value));
                if ([...values.values()].every((value) => !value))
                    continue;
                const name = values.get('name') ?? '';
                const email = (values.get('email') ?? '').toLowerCase();
                const employeeCodeCell = excelRow.getCell(headerIndexes.get('employeeCode'));
                const employeeCode = (employeeCodeCell.text ||
                    values.get('employeeCode') ||
                    '')
                    .trim()
                    .toUpperCase();
                const roleText = normalize(values.get('role') || 'staff');
                const role = this.readRole(roleText);
                if (!name || name.length > 255)
                    throw new Error('Họ tên bắt buộc và tối đa 255 ký tự');
                if (email.length > 255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
                    throw new Error('Email không hợp lệ');
                if (!employeeCode || employeeCode.length > 64)
                    throw new Error('Mã nhân viên bắt buộc, tối đa 64 ký tự');
                if (!role)
                    throw new Error('Vai trò không hợp lệ hoặc không được import');
                if (['leader', 'viewer'].includes(role) &&
                    process.env.ORGANIZATION_ENABLED !== 'true')
                    throw new Error('Cần bật cơ cấu tổ chức để import vai trò này');
                const departmentValue = values.get('department') ?? '';
                if (!departmentValue)
                    throw new Error('Khoa/phòng bắt buộc');
                rows.push({
                    rowNumber,
                    name,
                    email,
                    employeeCode,
                    role,
                    departmentId: 0,
                    branchId: null,
                });
            }
            catch (error) {
                errors.push({
                    row: rowNumber,
                    message: error instanceof Error
                        ? error.message
                        : 'Dữ liệu dòng không hợp lệ',
                });
            }
        }
        if (!rows.length && !errors.length)
            errors.push({ row: 0, message: 'File không có dòng nhân viên' });
        const query = (sql, parameters) => manager
            ? manager.query(sql, parameters)
            : this.db.query(sql, parameters);
        const [departments, branches] = await Promise.all([
            query('SELECT id,name,branchId FROM departments'),
            query('SELECT id,name FROM branches'),
        ]);
        for (const row of rows) {
            const excelRow = sheet.getRow(row.rowNumber);
            try {
                const departmentValue = cellText(excelRow.getCell(headerIndexes.get('department')).value);
                const department = this.resolveNamedId(departmentValue, departments, (item) => item.name);
                if (!department)
                    throw new Error('Không tìm thấy khoa/phòng');
                row.departmentId = department.id;
                const branchColumn = headerIndexes.get('branch');
                const branchValue = branchColumn
                    ? cellText(excelRow.getCell(branchColumn).value)
                    : '';
                const branch = branchValue
                    ? this.resolveNamedId(branchValue, branches, (item) => item.name)
                    : null;
                if (branchValue && !branch)
                    throw new Error('Không tìm thấy chi nhánh');
                if (branch &&
                    department.branchId != null &&
                    Number(branch.id) !== Number(department.branchId))
                    throw new Error('Khoa/phòng không thuộc chi nhánh đã chọn');
                row.branchId = branch?.id ?? department.branchId ?? null;
            }
            catch (error) {
                errors.push({
                    row: row.rowNumber,
                    message: error instanceof Error ? error.message : 'Khoa/phòng không hợp lệ',
                });
            }
        }
        this.addInFileDuplicates(rows, errors, 'email', 'Email');
        this.addInFileDuplicates(rows, errors, 'employeeCode', 'Mã nhân viên');
        const emails = [...new Set(rows.map((row) => row.email))];
        const codes = [...new Set(rows.map((row) => row.employeeCode))];
        if (emails.length) {
            const existing = await query(`SELECT email FROM users WHERE LOWER(email) IN (${emails.map(() => '?').join(',')})`, emails);
            const found = new Set(existing.map((user) => user.email.toLowerCase()));
            for (const row of rows)
                if (found.has(row.email))
                    errors.push({
                        row: row.rowNumber,
                        message: 'Email đã tồn tại; chính sách import không cập nhật tài khoản',
                    });
        }
        if (codes.length) {
            const existing = await query(`SELECT employeeCode FROM users WHERE employeeCode IN (${codes.map(() => '?').join(',')})`, codes);
            const found = new Set(existing.map((user) => user.employeeCode.toUpperCase()));
            for (const row of rows)
                if (found.has(row.employeeCode))
                    errors.push({
                        row: row.rowNumber,
                        message: 'Mã nhân viên đã tồn tại',
                    });
        }
        return { rows, errors };
    }
    readRole(value) {
        const roles = {
            staff: 'staff',
            nhanvien: 'staff',
            manager: 'manager',
            truongkhoa: 'manager',
            leader: 'leader',
            truongnhom: 'leader',
            viewer: 'viewer',
            chixem: 'viewer',
            admin: null,
            quantrivien: null,
        };
        return roles[value] ?? null;
    }
    resolveNamedId(value, rows, getName) {
        const id = Number(value);
        if (Number.isSafeInteger(id) && id > 0)
            return rows.find((row) => Number(row.id) === id) ?? null;
        const matches = rows.filter((row) => normalize(getName(row)) === normalize(value));
        return matches.length === 1 ? matches[0] : null;
    }
    addInFileDuplicates(rows, errors, key, label) {
        const seen = new Set();
        for (const row of rows) {
            const value = row[key].toLowerCase();
            if (seen.has(value))
                errors.push({
                    row: row.rowNumber,
                    message: `${label} bị trùng trong file`,
                });
            seen.add(value);
        }
    }
};
exports.EmployeeImportService = EmployeeImportService;
exports.EmployeeImportService = EmployeeImportService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeorm_1.DataSource])
], EmployeeImportService);
//# sourceMappingURL=employee-import.service.js.map