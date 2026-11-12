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
Object.defineProperty(exports, "__esModule", { value: true });
exports.ReportBuilderService = exports.reportColumns = exports.builderEnabled = void 0;
exports.nextReportRun = nextReportRun;
const common_1 = require("@nestjs/common");
const typeorm_1 = require("typeorm");
const node_crypto_1 = require("node:crypto");
const ExcelJS = __importStar(require("exceljs"));
const nodemailer = __importStar(require("nodemailer"));
const report_period_1 = require("./report-period");
const work_policy_1 = require("../work/work-policy");
const patient_data_policy_1 = require("../common/patient-data-policy");
const builderEnabled = () => process.env.WORK_FOUNDATION_ENABLED === 'true' &&
    process.env.REPORT_BUILDER_ENABLED === 'true';
exports.builderEnabled = builderEnabled;
exports.reportColumns = {
    id: 'Mã việc',
    title: 'Công việc',
    assignee: 'Người thực hiện',
    department: 'Khoa/phòng',
    status: 'Trạng thái',
    priority: 'Ưu tiên',
    dueDate: 'Hạn thực hiện',
    progress: 'Tiến độ (%)',
    completedAt: 'Hoàn thành lúc',
};
const parse = (value) => typeof value === 'string' ? JSON.parse(value) : value;
function nextReportRun(period, hour, now = new Date()) {
    const day = (0, work_policy_1.vietnamDay)(now), bounds = (0, report_period_1.periodBounds)(period, day);
    return (new Date(bounds.end + 'T' + String(hour).padStart(2, '0') + ':00:00+07:00').getTime() + 86400000);
}
let ReportBuilderService = class ReportBuilderService {
    db;
    constructor(db) {
        this.db = db;
    }
    ready(actor) {
        if (!(0, exports.builderEnabled)())
            throw new common_1.ServiceUnavailableException('Báo cáo tùy chỉnh chưa được bật');
        if (actor.role !== 'admin')
            throw new common_1.ForbiddenException('Chỉ quản trị viên được quản lý báo cáo tùy chỉnh');
    }
    config(value) {
        if (!value || typeof value !== 'object')
            throw new common_1.BadRequestException('Cấu hình không hợp lệ');
        (0, report_period_1.periodBounds)(value.period);
        if (!['company', 'department', 'branch', 'user'].includes(value.scope))
            throw new common_1.BadRequestException('Phạm vi không hợp lệ');
        if ((value.scope === 'company' && value.scopeId != null) ||
            (value.scope !== 'company' &&
                (!Number.isSafeInteger(value.scopeId) || value.scopeId < 1)))
            throw new common_1.BadRequestException('Cần chọn đúng mã phạm vi');
        if (!Array.isArray(value.columns) ||
            !value.columns.length ||
            value.columns.length > Object.keys(exports.reportColumns).length ||
            new Set(value.columns).size !== value.columns.length ||
            value.columns.some((key) => !Object.hasOwn(exports.reportColumns, key)))
            throw new common_1.BadRequestException('Danh sách cột không hợp lệ');
        if ((value.status && !['todo', 'doing', 'done'].includes(value.status)) ||
            (value.priority && !['low', 'medium', 'high'].includes(value.priority)))
            throw new common_1.BadRequestException('Bộ lọc không hợp lệ');
        return {
            period: value.period,
            scope: value.scope,
            scopeId: value.scope === 'company' ? undefined : value.scopeId,
            columns: value.columns,
            status: value.status || undefined,
            priority: value.priority || undefined,
        };
    }
    async list(actor) {
        this.ready(actor);
        const items = await this.db.query('SELECT id,title,ownerId,config,version,active,createdAt,updatedAt FROM report_templates ORDER BY id DESC LIMIT 200');
        return {
            items: items.map((row) => ({ ...row, config: parse(row.config) })),
            columns: exports.reportColumns,
        };
    }
    async save(id, dto, actor) {
        this.ready(actor);
        const title = String(dto.title || '').trim(), config = this.config(dto.config);
        if (title.length < 3 || title.length > 160)
            throw new common_1.BadRequestException('Tên mẫu cần từ 3 đến 160 ký tự');
        (0, patient_data_policy_1.assertOperationalText)(title);
        return this.db.transaction(async (db) => {
            if (config.scopeId) {
                const table = {
                    user: 'users',
                    department: 'departments',
                    branch: 'branches',
                }[config.scope];
                if (!(await db.query('SELECT id FROM ' + table + ' WHERE id=?', [
                    config.scopeId,
                ])).length)
                    throw new common_1.BadRequestException('Phạm vi không tồn tại');
            }
            if (id) {
                const result = await db.query('UPDATE report_templates SET title=?,config=?,active=?,version=version+1 WHERE id=? AND version=?', [
                    title,
                    JSON.stringify(config),
                    dto.active !== false,
                    id,
                    dto.version,
                ]);
                if (!result.affectedRows)
                    throw new common_1.BadRequestException('Mẫu đã thay đổi; tải lại trước khi lưu');
            }
            else {
                const result = await db.query('INSERT INTO report_templates(title,ownerId,config) VALUES(?,?,?)', [title, actor.id, JSON.stringify(config)]);
                id = Number(result.insertId);
            }
            await db.query("INSERT INTO audit_events(actorId,actorName,entityType,entityId,action,summary) VALUES(?,?,'report_template',?,'report.template.save',?)", [actor.id, actor.name, id, title]);
            return { id };
        });
    }
    async template(id) {
        const [row] = await this.db.query('SELECT * FROM report_templates WHERE id=? AND active=true', [id]);
        if (!row)
            throw new common_1.NotFoundException('Mẫu báo cáo không còn hoạt động');
        return { ...row, config: this.config(parse(row.config)) };
    }
    async preview(id, date, page, actor, exportAll = false) {
        this.ready(actor);
        const template = await this.template(id), config = template.config, bounds = (0, report_period_1.periodBounds)(config.period, date);
        if (!Number.isSafeInteger(page) || page < 1 || page > 100000)
            throw new common_1.BadRequestException('Trang không hợp lệ');
        const values = [bounds.start, bounds.end];
        let filter = 'm.deletedAt IS NULL AND t.dueDate>=? AND t.dueDate<=?';
        if (config.scopeId) {
            filter +=
                config.scope === 'department'
                    ? ' AND u.departmentId=?'
                    : config.scope === 'branch'
                        ? ' AND COALESCE(d.branchId,u.branchId)=?'
                        : ' AND t.assigneeId=?';
            values.push(config.scopeId);
        }
        if (config.status) {
            filter += ' AND t.status=?';
            values.push(config.status);
        }
        if (config.priority) {
            filter += ' AND t.priority=?';
            values.push(config.priority);
        }
        const from = ' FROM tasks t LEFT JOIN users u ON u.id=t.assigneeId LEFT JOIN departments d ON d.id=u.departmentId LEFT JOIN task_operations m ON m.taskId=t.id WHERE ' +
            filter;
        const [count] = await this.db.query('SELECT COUNT(*) total' + from, values);
        if (exportAll && Number(count.total) > 10000)
            throw new common_1.PayloadTooLargeException('Báo cáo vượt 10.000 dòng; chọn phạm vi hoặc kỳ nhỏ hơn');
        const rows = await this.db.query("SELECT t.id,t.title,u.name assignee,d.name department,t.status,t.priority,DATE_FORMAT(t.dueDate,'%Y-%m-%d') dueDate,t.progress,DATE_FORMAT(m.completedAt,'%Y-%m-%d %H:%i:%s') completedAt" +
            from +
            ' ORDER BY t.dueDate,t.id LIMIT ? OFFSET ?', [...values, exportAll ? 10000 : 100, exportAll ? 0 : (page - 1) * 100]);
        return {
            template: {
                id: template.id,
                title: template.title,
                version: template.version,
            },
            bounds,
            columns: config.columns.map((key) => ({
                key,
                label: exports.reportColumns[key],
            })),
            rows: rows.map((row) => Object.fromEntries(config.columns.map((key) => [key, row[key] ?? null]))),
            total: Number(count.total),
            page,
            pageSize: exportAll ? 10000 : 100,
        };
    }
    async schedules(actor) {
        this.ready(actor);
        const [items, people] = await Promise.all([
            this.db.query('SELECT s.*,t.title,t.config FROM report_delivery_schedules s JOIN report_templates t ON t.id=s.templateId ORDER BY s.id DESC LIMIT 200'),
            this.db.query("SELECT id,name FROM users WHERE isActive=true AND role='admin' ORDER BY name,id"),
        ]);
        const jobs = await this.db.query('SELECT id,scheduleId,state,attempts,errorCode,runAt,finishedAt FROM report_delivery_jobs ORDER BY id DESC LIMIT 100');
        return {
            items: items.map((row) => ({
                ...row,
                recipients: parse(row.recipients),
                config: parse(row.config),
            })),
            people,
            jobs,
            deliveryEnabled: process.env.REPORT_AUTOMATION_ENABLED === 'true',
        };
    }
    async saveSchedule(id, dto, actor) {
        this.ready(actor);
        const template = await this.template(dto.templateId);
        if (!Array.isArray(dto.recipients) ||
            !dto.recipients.length ||
            dto.recipients.length > 20 ||
            new Set(dto.recipients).size !== dto.recipients.length ||
            dto.recipients.some((value) => !Number.isSafeInteger(value) || value < 1) ||
            !Number.isInteger(dto.hourVN) ||
            dto.hourVN < 0 ||
            dto.hourVN > 23)
            throw new common_1.BadRequestException('Lịch và người nhận không hợp lệ');
        const recipients = await this.db.query("SELECT id FROM users WHERE isActive=true AND role='admin' AND id IN (" +
            dto.recipients.map(() => '?').join(',') +
            ')', dto.recipients);
        if (recipients.length !== dto.recipients.length)
            throw new common_1.BadRequestException('Người nhận phải là quản trị viên đang hoạt động');
        const nextRun = new Date(nextReportRun(template.config.period, dto.hourVN));
        const time = new Intl.DateTimeFormat('sv-SE', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
        }).format(nextRun);
        return this.db.transaction(async (db) => {
            if (id) {
                const result = await db.query('UPDATE report_delivery_schedules SET templateId=?,recipients=?,hourVN=?,active=?,nextRun=?,version=version+1 WHERE id=? AND version=?', [
                    dto.templateId,
                    JSON.stringify(dto.recipients),
                    dto.hourVN,
                    dto.active,
                    time,
                    id,
                    dto.version,
                ]);
                if (!result.affectedRows)
                    throw new common_1.BadRequestException('Lịch đã thay đổi; cần tải lại');
            }
            else {
                id = Number((await db.query('INSERT INTO report_delivery_schedules(templateId,ownerId,recipients,hourVN,active,nextRun) VALUES(?,?,?,?,?,?)', [
                    dto.templateId,
                    actor.id,
                    JSON.stringify(dto.recipients),
                    dto.hourVN,
                    dto.active,
                    time,
                ])).insertId);
            }
            await db.query("INSERT INTO audit_events(actorId,actorName,entityType,entityId,action,summary) VALUES(?,?,'report_schedule',?,'report.schedule.save','Cập nhật lịch gửi báo cáo')", [actor.id, actor.name, id]);
            return { id };
        });
    }
    async deliver(to, subject, bytes, jobId) {
        const { SMTP_HOST: host, SMTP_USER: user, SMTP_PASS: pass } = process.env, port = Number(process.env.SMTP_PORT || 587), secure = process.env.SMTP_SECURE === 'true' || port === 465;
        if (!host || !user || !pass)
            throw Error('SMTP_UNAVAILABLE');
        const transport = nodemailer.createTransport({
            host,
            port,
            secure,
            requireTLS: !secure,
            auth: { user, pass },
            connectionTimeout: 10000,
            greetingTimeout: 10000,
            socketTimeout: 30000,
        });
        try {
            await transport.sendMail({
                from: process.env.SMTP_FROM || user,
                to,
                subject,
                text: 'Báo cáo công việc theo lịch đã đăng ký. File Excel đính kèm chỉ gồm các cột trong mẫu đã chọn.',
                messageId: '<careops-report-' +
                    jobId +
                    '-' +
                    Buffer.from(to).toString('hex') +
                    '@careops.local>',
                attachments: [
                    {
                        filename: 'careops-report.xlsx',
                        content: bytes,
                        contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
                    },
                ],
            });
        }
        finally {
            transport.close();
        }
    }
    async tick(now = new Date()) {
        if (!(0, exports.builderEnabled)() || process.env.REPORT_AUTOMATION_ENABLED !== 'true')
            return;
        const vn = new Intl.DateTimeFormat('sv-SE', {
            timeZone: 'Asia/Ho_Chi_Minh',
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
        }).format(now);
        await this.db.transaction(async (db) => {
            const due = await db.query('SELECT s.*,t.config,t.version templateVersion FROM report_delivery_schedules s JOIN report_templates t ON t.id=s.templateId WHERE s.active=true AND t.active=true AND s.nextRun<=? ORDER BY s.id LIMIT 20 FOR UPDATE', [vn]);
            for (const schedule of due) {
                const config = this.config(parse(schedule.config));
                const runDay = typeof schedule.nextRun === 'string'
                    ? schedule.nextRun.slice(0, 10)
                    : (0, work_policy_1.vietnamDay)(schedule.nextRun);
                const bounds = (0, report_period_1.previousPeriod)(config.period, runDay);
                await db.query('INSERT IGNORE INTO report_delivery_jobs(scheduleId,scheduleVersion,templateVersion,runAt,reportDate,delivered,runAfter) VALUES(?,?,?,?,?,JSON_ARRAY(),UTC_TIMESTAMP())', [
                    schedule.id,
                    schedule.version,
                    schedule.templateVersion,
                    schedule.nextRun,
                    bounds.start,
                ]);
                const next = new Date(nextReportRun(config.period, schedule.hourVN, now));
                const nextVN = new Intl.DateTimeFormat('sv-SE', {
                    timeZone: 'Asia/Ho_Chi_Minh',
                    year: 'numeric',
                    month: '2-digit',
                    day: '2-digit',
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                    hour12: false,
                }).format(next);
                await db.query('UPDATE report_delivery_schedules SET nextRun=? WHERE id=?', [nextVN, schedule.id]);
            }
        });
        await this.db.query("UPDATE report_delivery_jobs SET state='failed',errorCode='WORKER_INTERRUPTED',finishedAt=UTC_TIMESTAMP(),leaseUntil=NULL,leaseToken=NULL WHERE state='running' AND attempts>=3 AND leaseUntil<UTC_TIMESTAMP()");
        const candidates = await this.db.query("SELECT id FROM report_delivery_jobs WHERE attempts<3 AND ((state='queued' AND runAfter<=UTC_TIMESTAMP()) OR (state='running' AND leaseUntil<UTC_TIMESTAMP())) ORDER BY id LIMIT 3");
        for (const candidate of candidates) {
            const lease = (0, node_crypto_1.randomUUID)(), claim = await this.db.query("UPDATE report_delivery_jobs SET state='running',attempts=attempts+1,leaseToken=?,leaseUntil=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 15 MINUTE) WHERE id=? AND attempts<3 AND ((state='queued' AND runAfter<=UTC_TIMESTAMP()) OR (state='running' AND leaseUntil<UTC_TIMESTAMP()))", [lease, candidate.id]);
            if (!claim.affectedRows)
                continue;
            try {
                const [job] = await this.db.query('SELECT j.*,s.ownerId,s.templateId,s.recipients,s.active,s.version scheduleCurrent,t.version templateCurrent FROM report_delivery_jobs j JOIN report_delivery_schedules s ON s.id=j.scheduleId JOIN report_templates t ON t.id=s.templateId WHERE j.id=?', [candidate.id]);
                if (!job ||
                    !job.active ||
                    job.scheduleVersion !== job.scheduleCurrent ||
                    job.templateVersion !== job.templateCurrent)
                    throw Error('SCHEDULE_CHANGED');
                const [owner] = await this.db.query("SELECT id,name,role FROM users WHERE id=? AND isActive=true AND role='admin'", [job.ownerId]);
                if (!owner)
                    throw Error('OWNER_ACCESS_REVOKED');
                const date = typeof job.reportDate === 'string'
                    ? job.reportDate.slice(0, 10)
                    : (0, work_policy_1.vietnamDay)(job.reportDate);
                const report = await this.preview(job.templateId, date, 1, owner, true), book = new ExcelJS.Workbook(), sheet = book.addWorksheet('Báo cáo');
                sheet.columns = report.columns.map((column) => ({
                    header: column.label,
                    key: column.key,
                    width: 26,
                }));
                for (const row of report.rows)
                    sheet.addRow(row);
                sheet.getRow(1).font = { bold: true };
                sheet.views = [{ state: 'frozen', ySplit: 1 }];
                const bytes = Buffer.from(await book.xlsx.writeBuffer());
                if (bytes.length > 8 * 1024 * 1024)
                    throw Error('REPORT_TOO_LARGE');
                const delivered = parse(job.delivered);
                for (const userId of parse(job.recipients)) {
                    if (delivered.includes(userId))
                        continue;
                    const [fresh] = await this.db.query("SELECT u.email FROM users u JOIN report_delivery_schedules s ON s.id=? JOIN report_templates t ON t.id=s.templateId JOIN users owner ON owner.id=s.ownerId WHERE u.id=? AND u.isActive=true AND u.role='admin' AND owner.isActive=true AND owner.role='admin' AND s.active=true AND t.active=true AND s.version=? AND t.version=?", [job.scheduleId, userId, job.scheduleVersion, job.templateVersion]);
                    if (!fresh)
                        throw Error('RECIPIENT_ACCESS_REVOKED');
                    await this.deliver(fresh.email, report.template.title, bytes, Number(job.id));
                    delivered.push(userId);
                    await this.db.query('UPDATE report_delivery_jobs SET delivered=? WHERE id=? AND leaseToken=?', [JSON.stringify(delivered), job.id, lease]);
                }
                await this.db.query("UPDATE report_delivery_jobs SET state='completed',finishedAt=NOW(),errorCode=NULL,leaseToken=NULL,leaseUntil=NULL WHERE id=? AND leaseToken=?", [job.id, lease]);
            }
            catch (error) {
                const code = error instanceof Error &&
                    /^(SMTP_UNAVAILABLE|SCHEDULE_CHANGED|OWNER_ACCESS_REVOKED|RECIPIENT_ACCESS_REVOKED|REPORT_TOO_LARGE)$/.test(error.message)
                    ? error.message
                    : 'DELIVERY_FAILED';
                await this.db.query("UPDATE report_delivery_jobs SET state=CASE WHEN attempts>=3 OR ?<>'DELIVERY_FAILED' THEN 'failed' ELSE 'queued' END,errorCode=?,runAfter=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 10 MINUTE),leaseToken=NULL,leaseUntil=NULL WHERE id=? AND leaseToken=?", [code, code, candidate.id, lease]);
            }
        }
    }
};
exports.ReportBuilderService = ReportBuilderService;
exports.ReportBuilderService = ReportBuilderService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeorm_1.DataSource])
], ReportBuilderService);
//# sourceMappingURL=report-builder.service.js.map