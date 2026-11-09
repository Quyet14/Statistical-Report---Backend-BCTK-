import ExcelJS from 'exceljs';
import {
  BadRequestException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { DataSource, EntityManager } from 'typeorm';
import { EmployeeImportService } from './employee-import.service';

async function workbookBuffer(rows: Array<string[]>) {
  const workbook = new ExcelJS.Workbook();
  const sheet = workbook.addWorksheet('Nhân sự');
  sheet.addRow([
    'Họ tên',
    'Email',
    'Mã nhân viên',
    'Vai trò',
    'Khoa/phòng',
    'Chi nhánh',
  ]);
  rows.forEach((row) => sheet.addRow(row));
  const bytes = await workbook.xlsx.writeBuffer();
  return Buffer.from(new Uint8Array(bytes));
}

describe('EmployeeImportService', () => {
  const originalImportEnabled = process.env.EMPLOYEE_IMPORT_ENABLED;
  const originalOrganizationEnabled = process.env.ORGANIZATION_ENABLED;

  afterEach(() => {
    if (originalImportEnabled === undefined)
      delete process.env.EMPLOYEE_IMPORT_ENABLED;
    else process.env.EMPLOYEE_IMPORT_ENABLED = originalImportEnabled;
    if (originalOrganizationEnabled === undefined)
      delete process.env.ORGANIZATION_ENABLED;
    else process.env.ORGANIZATION_ENABLED = originalOrganizationEnabled;
  });

  it('previews valid xlsx rows with normalized email and resolved departments', async () => {
    process.env.EMPLOYEE_IMPORT_ENABLED = 'true';
    process.env.ORGANIZATION_ENABLED = 'true';
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('FROM departments'))
        return [{ id: 8, name: 'Khoa Nội', branchId: 3 }];
      if (sql.includes('FROM branches'))
        return [{ id: 3, name: 'Bệnh viện chính' }];
      return [];
    });
    const service = new EmployeeImportService({ query } as never as DataSource);
    const preview = await service.preview(
      await workbookBuffer([
        ['Nguyễn An', 'AN@example.test', 'NV001', '', 'Khoa Nội', ''],
      ]),
    );

    expect(preview).toMatchObject({
      totalRows: 1,
      valid: true,
      rows: [
        {
          rowNumber: 2,
          name: 'Nguyễn An',
          email: 'an@example.test',
          employeeCode: 'NV001',
          role: 'staff',
          departmentId: 8,
          branchId: 3,
        },
      ],
      errors: [],
    });
  });

  it('marks new imported accounts for a forced first-login password change', async () => {
    process.env.EMPLOYEE_IMPORT_ENABLED = 'true';
    process.env.ORGANIZATION_ENABLED = 'true';
    const statements: string[] = [];
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('FROM departments'))
        return [{ id: 8, name: 'Khoa Nội', branchId: null }];
      if (sql.startsWith('INSERT INTO users')) {
        statements.push(sql);
        return { insertId: 101 };
      }
      return [];
    });
    const manager = { query } as never as EntityManager;
    const db = {
      transaction: (callback: (transaction: EntityManager) => unknown) =>
        callback(manager),
    };
    const service = new EmployeeImportService(db as never as DataSource);

    const result = await service.commit(
      await workbookBuffer([
        ['Nhân viên Một', 'one@example.test', 'NV001', '', 'Khoa Nội', ''],
      ]),
      'LongTemporaryPass123!',
      { id: 1, name: 'Admin', role: 'admin' } as never,
    );

    expect(result).toEqual({ importedCount: 1 });
    expect(statements).toHaveLength(1);
    expect(statements[0]).toContain(
      'tokenVersion,mustChangePassword) VALUES(?,?,?,?,?,?,?,?,0,true)',
    );
  });

  it('rejects every row with duplicate identifiers before creating any account', async () => {
    process.env.EMPLOYEE_IMPORT_ENABLED = 'true';
    process.env.ORGANIZATION_ENABLED = 'true';
    const inserts: string[] = [];
    const query = jest.fn(async (sql: string) => {
      if (sql.includes('FROM departments'))
        return [{ id: 8, name: 'Khoa Nội', branchId: null }];
      if (sql.includes('FROM branches')) return [];
      if (sql.startsWith('INSERT INTO users')) inserts.push(sql);
      return [];
    });
    const manager = { query } as never as EntityManager;
    const db = {
      transaction: (callback: (transaction: EntityManager) => unknown) =>
        callback(manager),
    };
    const service = new EmployeeImportService(db as never as DataSource);
    const buffer = await workbookBuffer([
      [
        'Nhân viên Một',
        'same@example.test',
        'NV001',
        'Nhân viên',
        'Khoa Nội',
        '',
      ],
      [
        'Nhân viên Hai',
        'SAME@example.test',
        'NV002',
        'Nhân viên',
        'Khoa Nội',
        '',
      ],
    ]);

    await expect(
      service.commit(buffer, 'LongTemporaryPass123!', {
        id: 1,
        name: 'Admin',
        role: 'admin',
      } as never),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(inserts).toHaveLength(0);
  });

  it('keeps import unavailable until the explicit feature flag is enabled', async () => {
    delete process.env.EMPLOYEE_IMPORT_ENABLED;
    process.env.ORGANIZATION_ENABLED = 'true';
    const service = new EmployeeImportService({} as DataSource);
    await expect(
      service.preview(Buffer.from('invalid')),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(service.capabilities()).toEqual({ enabled: false });
  });

  it('keeps import unavailable until the organization schema is enabled', async () => {
    process.env.EMPLOYEE_IMPORT_ENABLED = 'true';
    delete process.env.ORGANIZATION_ENABLED;
    const service = new EmployeeImportService({} as DataSource);
    await expect(
      service.preview(Buffer.from('invalid')),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(service.capabilities()).toEqual({ enabled: false });
  });
});
