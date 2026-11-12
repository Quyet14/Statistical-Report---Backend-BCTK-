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
exports.WorkOfflineService = exports.offlineEnabled = void 0;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const jwt = __importStar(require("jsonwebtoken"));
const typeorm_1 = require("typeorm");
const security_config_1 = require("../common/security-config");
const work_service_1 = require("./work.service");
const work_collaboration_policy_1 = require("./work-collaboration-policy");
const task_dependencies_1 = require("./task-dependencies");
const offlineEnabled = () => (0, work_collaboration_policy_1.collaborationEnabled)() && process.env.OFFLINE_TASKS_ENABLED === 'true';
exports.offlineEnabled = offlineEnabled;
let WorkOfflineService = class WorkOfflineService {
    db;
    work;
    constructor(db, work) {
        this.db = db;
        this.work = work;
    }
    ready(actor) {
        if (!(0, exports.offlineEnabled)())
            throw new common_1.ServiceUnavailableException('Ngoại tuyến chưa được bật');
        if (actor.role === 'viewer')
            throw new common_1.ForbiddenException('Tài khoản chỉ xem không dùng chỉnh sửa ngoại tuyến');
    }
    own(task, actor) {
        if (task.assigneeId !== actor.id && !task.isParticipant)
            throw new common_1.ForbiddenException('Chỉ lưu ngoại tuyến công việc bạn trực tiếp thực hiện hoặc phối hợp');
    }
    hash(task) {
        return (0, node_crypto_1.createHash)('sha256')
            .update(JSON.stringify({
            id: Number(task.id),
            title: task.title,
            assigneeId: task.assigneeId,
            reviewerId: task.reviewerId ?? null,
            approvalState: task.approvalState ?? 'draft',
            status: task.status,
            progress: Number(task.progress),
            dueDate: task.dueDate ?? null,
            items: [...task.checklist]
                .sort((a, b) => a.id - b.id)
                .map((i) => ({
                id: Number(i.id),
                title: i.title,
                completed: !!i.completed,
                fieldType: i.fieldType ?? 'tick',
                numberValue: i.numberValue == null ? null : Number(i.numberValue),
                signedById: i.signedById ?? null,
                outcome: i.outcome ?? null,
            })),
        }))
            .digest('hex');
    }
    async version(actor, db = this.db) {
        const [user] = await db.query('SELECT tokenVersion FROM users WHERE id=? AND isActive=true', [actor.id]);
        if (!user)
            throw new common_1.ForbiddenException('Tài khoản không còn hoạt động');
        return Number(user.tokenVersion || 0);
    }
    snapshot(task, actor, version) {
        return {
            id: Number(task.id),
            title: task.title,
            status: task.status,
            progress: Number(task.progress),
            locked: !!task.locked && task.status !== 'done',
            dueDate: task.dueDate ?? null,
            reviewerId: task.reviewerId ?? null,
            items: task.checklist.map((item) => ({
                id: Number(item.id),
                title: item.title,
                completed: !!item.completed,
                type: item.fieldType ?? 'tick',
                editable: (item.fieldType ?? 'tick') === 'tick' &&
                    item.outcome !== 'fail' &&
                    !task.locked,
            })),
            snapshotProof: jwt.sign({
                type: 'offline-snapshot',
                sub: actor.id,
                taskId: Number(task.id),
                hash: this.hash(task),
                version,
            }, (0, security_config_1.jwtSecret)(), { algorithm: 'HS256', expiresIn: '24h' }),
        };
    }
    async prepare(ids, actor) {
        this.ready(actor);
        if (!Array.isArray(ids) ||
            !ids.length ||
            ids.length > 50 ||
            new Set(ids).size !== ids.length ||
            ids.some((id) => !Number.isSafeInteger(id) || id < 1))
            throw new common_1.BadRequestException('Chọn từ 1 đến 50 công việc không trùng');
        const version = await this.version(actor);
        const tasks = [];
        for (const id of ids) {
            const task = await this.work.findOne(id, actor);
            this.own(task, actor);
            tasks.push(this.snapshot(task, actor, version));
        }
        return {
            ownerId: actor.id,
            ownerName: actor.name || 'Người dùng',
            preparedAt: Date.now(),
            expiresAt: Date.now() + 86400000,
            tasks,
        };
    }
    async sync(id, proof, changes, actor) {
        this.ready(actor);
        if (!Array.isArray(changes) ||
            !changes.length ||
            changes.length > 100 ||
            new Set(changes.map((change) => change.id)).size !== changes.length ||
            changes.some((change) => !Number.isSafeInteger(change.id) ||
                change.id < 1 ||
                typeof change.completed !== 'boolean'))
            throw new common_1.BadRequestException('Thay đổi checklist không hợp lệ');
        let claim;
        try {
            const result = jwt.verify(proof, (0, security_config_1.jwtSecret)(), { algorithms: ['HS256'] });
            if (typeof result === 'string' ||
                result.type !== 'offline-snapshot' ||
                Number(result.sub) !== actor.id ||
                result.taskId !== id ||
                typeof result.hash !== 'string' ||
                !/^[a-f0-9]{64}$/.test(result.hash))
                throw Error();
            claim = result;
        }
        catch {
            throw new common_1.ConflictException('Bản ngoại tuyến đã hết hạn hoặc không hợp lệ; cần lấy bản mới');
        }
        return this.db.transaction(async (db) => {
            await db.query("SET time_zone='+07:00'");
            await (0, task_dependencies_1.lockDependencyGraph)(db);
            await this.work.task(id, actor, db, true);
            let task = await this.work.findOne(id, actor, db);
            this.own(task, actor);
            const version = await this.version(actor, db);
            if (claim.version !== version)
                throw new common_1.ConflictException('Thông tin đăng nhập đã thay đổi; cần lấy bản ngoại tuyến mới');
            for (const change of changes) {
                const item = task.checklist.find((item) => item.id === change.id);
                if (!item || item.fieldType !== 'tick' || item.outcome === 'fail')
                    throw new common_1.ConflictException('Mục checklist đã thay đổi hoặc cần xử lý trực tuyến');
            }
            const same = changes.every((change) => task.checklist.find((item) => item.id === change.id)
                .completed === change.completed);
            if ((task.locked || task.status === 'done') && !same)
                throw new common_1.ConflictException('Công việc đã khóa hoặc hoàn thành; cần xử lý trực tuyến trước');
            if (this.hash(task) !== claim.hash) {
                if (same)
                    return {
                        alreadyApplied: true,
                        task: this.snapshot(task, actor, version),
                    };
                throw new common_1.ConflictException('Công việc đã thay đổi trên máy chủ; cần kiểm tra và xử lý xung đột');
            }
            if (!same)
                for (const change of [...changes].sort((a, b) => Number(a.completed) - Number(b.completed))) {
                    const current = task.checklist.find((item) => item.id === change.id);
                    if (current.completed !== change.completed)
                        task = await this.work.checklist(id, change.id, { completed: change.completed, source: 'offline' }, actor, db);
                }
            return {
                alreadyApplied: same,
                task: this.snapshot(task, actor, version),
            };
        });
    }
};
exports.WorkOfflineService = WorkOfflineService;
exports.WorkOfflineService = WorkOfflineService = __decorate([
    (0, common_1.Injectable)(),
    __metadata("design:paramtypes", [typeorm_1.DataSource,
        work_service_1.WorkService])
], WorkOfflineService);
//# sourceMappingURL=work-offline.service.js.map