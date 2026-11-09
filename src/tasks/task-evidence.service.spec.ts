import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DataSource } from 'typeorm';
import { WorkService } from '../work/work.service';
import { TaskEvidenceService } from './task-evidence.service';

describe('TaskEvidenceService', () => {
  const originalEnabled = process.env.TASK_EVIDENCE_ENABLED;
  const originalWorkEnabled = process.env.WORK_FOUNDATION_ENABLED;
  const originalStorage = process.env.TASK_EVIDENCE_STORAGE_DIR;

  afterEach(() => {
    if (originalEnabled === undefined) delete process.env.TASK_EVIDENCE_ENABLED;
    else process.env.TASK_EVIDENCE_ENABLED = originalEnabled;
    if (originalWorkEnabled === undefined)
      delete process.env.WORK_FOUNDATION_ENABLED;
    else process.env.WORK_FOUNDATION_ENABLED = originalWorkEnabled;
    if (originalStorage === undefined)
      delete process.env.TASK_EVIDENCE_STORAGE_DIR;
    else process.env.TASK_EVIDENCE_STORAGE_DIR = originalStorage;
  });

  it('stores only recognized image bytes outside public storage and audits the upload', async () => {
    const root = await mkdtemp(join(tmpdir(), 'task-evidence-'));
    process.env.TASK_EVIDENCE_ENABLED = 'true';
    process.env.WORK_FOUNDATION_ENABLED = 'true';
    process.env.TASK_EVIDENCE_STORAGE_DIR = root;
    const queries: string[] = [];
    const manager = {
      query: jest.fn(async (sql: string) => {
        queries.push(sql);
        return { insertId: 42 };
      }),
    };
    const db = {
      transaction: (callback: (transaction: typeof manager) => unknown) =>
        callback(manager),
    };
    const work = {
      findOne: jest.fn().mockResolvedValue({
        id: 8,
        locked: false,
        createdById: 2,
      }),
    };
    const service = new TaskEvidenceService(
      db as never as DataSource,
      work as never as WorkService,
    );
    try {
      const saved = await service.add(
        8,
        {
          buffer: Buffer.from([0xff, 0xd8, 0xff, 0x00]),
          size: 4,
          originalname: '..\\proof.jpg',
        } as Express.Multer.File,
        { id: 3, role: 'staff', name: 'Staff' },
      );
      expect(saved).toMatchObject({
        id: 42,
        taskId: 8,
        uploaderId: 3,
        originalName: '.._proof.jpg',
        mimeType: 'image/jpeg',
        byteSize: 4,
      });
      expect(queries.some((sql) => sql.includes('audit_events'))).toBe(true);
      const insertCall = manager.query.mock.calls.find((call) =>
        call[0].includes('INSERT INTO task_evidence'),
      );
      const storageKey = insertCall?.[1][5] as string;
      expect((await readFile(join(root, storageKey))).length).toBe(4);
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('rejects spoofed MIME content and prevents evidence changes on locked tasks', async () => {
    const root = await mkdtemp(join(tmpdir(), 'task-evidence-'));
    process.env.TASK_EVIDENCE_ENABLED = 'true';
    process.env.WORK_FOUNDATION_ENABLED = 'true';
    process.env.TASK_EVIDENCE_STORAGE_DIR = root;
    const db = { query: jest.fn(), transaction: jest.fn() };
    const work = {
      findOne: jest.fn().mockResolvedValue({
        id: 8,
        locked: false,
        createdById: 2,
      }),
    };
    const service = new TaskEvidenceService(
      db as never as DataSource,
      work as never as WorkService,
    );
    try {
      await expect(
        service.add(
          8,
          {
            buffer: Buffer.from('not a real png'),
            size: 14,
            originalname: 'evidence.png',
            mimetype: 'image/png',
          } as Express.Multer.File,
          { id: 3, role: 'staff' },
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
      work.findOne.mockResolvedValue({
        id: 8,
        locked: true,
        createdById: 2,
      });
      await expect(
        service.add(
          8,
          {
            buffer: Buffer.from([0xff, 0xd8, 0xff]),
            size: 3,
            originalname: 'evidence.jpg',
          } as Express.Multer.File,
          { id: 3, role: 'staff' },
        ),
      ).rejects.toBeInstanceOf(ForbiddenException);
      expect(db.transaction).not.toHaveBeenCalled();
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  });

  it('does not expose evidence until explicitly enabled with a private absolute storage path', () => {
    process.env.TASK_EVIDENCE_ENABLED = 'true';
    process.env.WORK_FOUNDATION_ENABLED = 'true';
    delete process.env.TASK_EVIDENCE_STORAGE_DIR;
    const service = new TaskEvidenceService(
      {} as DataSource,
      {} as WorkService,
    );
    expect(service.capabilities()).toEqual({
      enabled: false,
      maxFileBytes: 5 * 1024 * 1024,
    });
  });
});
