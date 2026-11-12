"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.RefreshSessions = exports.SESSION_MAX_MS = exports.SESSION_IDLE_MS = void 0;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const rate_limit_stores_1 = require("./rate-limit-stores");
const security_config_1 = require("./security-config");
exports.SESSION_IDLE_MS = 30 * 60_000;
exports.SESSION_MAX_MS = 12 * 60 * 60_000;
const memory = new Map();
const digest = (value) => (0, node_crypto_1.createHash)('sha256').update(value).digest('hex');
const key = (sid) => (process.env.RATE_LIMIT_PREFIX ?? 'careops:') + 'session:' + sid;
const rotateScript = `
local text = redis.call('GET', KEYS[1])
if not text then return 0 end
local r = cjson.decode(text)
local now = tonumber(ARGV[3])
if r.created + tonumber(ARGV[4]) <= now or r.touched + tonumber(ARGV[5]) <= now then redis.call('DEL', KEYS[1]); return 0 end
if r.hash == ARGV[1] then
 r.previous = r.hash; r.grace = now + 15000; r.hash = ARGV[2]; r.touched = now
 redis.call('SET', KEYS[1], cjson.encode(r), 'PX', math.min(tonumber(ARGV[5]), r.created + tonumber(ARGV[4]) - now)); return 1
end
if r.previous == ARGV[1] then
 if r.grace >= now then return 2 end
 redis.call('DEL', KEYS[1])
end
return 0
`;
let RefreshSessions = class RefreshSessions {
    async command(...args) {
        try {
            return await (0, rate_limit_stores_1.sessionRedisCommand)(...args);
        }
        catch {
            throw new common_1.ServiceUnavailableException('Session store unavailable');
        }
    }
    usesRedis() {
        if (!process.env.RATE_LIMIT_REDIS_URL &&
            process.env.NODE_ENV === 'production')
            throw new common_1.ServiceUnavailableException('Session store unavailable');
        return !!process.env.RATE_LIMIT_REDIS_URL;
    }
    async create(user, deviceId) {
        const sid = (0, node_crypto_1.randomUUID)();
        const token = sid + '.' + (0, node_crypto_1.randomBytes)(32).toString('hex');
        const now = Date.now();
        const record = {
            ...(deviceId ? { deviceId } : {}),
            userId: user.id,
            email: user.email,
            version: user.tokenVersion ?? 0,
            hash: digest(token),
            created: now,
            touched: now,
        };
        if (this.usesRedis())
            await this.command('EVAL', `redis.call('SET',KEYS[1],ARGV[1],'PX',ARGV[2]);redis.call('SADD',KEYS[2],ARGV[3]);redis.call('EXPIRE',KEYS[2],ARGV[4]);return 1`, '2', key(sid), (process.env.RATE_LIMIT_PREFIX ?? 'careops:') +
                'session-user:' +
                user.id, JSON.stringify(record), String(exports.SESSION_IDLE_MS), sid, String(exports.SESSION_MAX_MS / 1000));
        else {
            for (const [id, r] of memory)
                if (r.touched + exports.SESSION_IDLE_MS <= now ||
                    r.created + exports.SESSION_MAX_MS <= now)
                    memory.delete(id);
            memory.set(sid, record);
        }
        return { sid, refreshToken: token, record };
    }
    async get(sid) {
        if (!/^[a-f0-9-]{36}$/.test(sid))
            return null;
        const text = this.usesRedis() ? await this.command('GET', key(sid)) : null;
        const record = this.usesRedis()
            ? text
                ? JSON.parse(String(text))
                : undefined
            : memory.get(sid);
        if (!record)
            return null;
        if (record.created + exports.SESSION_MAX_MS <= Date.now() ||
            record.touched + exports.SESSION_IDLE_MS <= Date.now()) {
            await this.revoke(sid);
            return null;
        }
        return record;
    }
    async inspect(token) {
        if (!/^[a-f0-9-]{36}\.[a-f0-9]{64}$/.test(token))
            throw new common_1.UnauthorizedException('Phiên đăng nhập đã hết hạn');
        const sid = token.split('.')[0];
        const record = await this.get(sid);
        const hash = digest(token);
        if (!record || (record.hash !== hash && record.previous !== hash))
            throw new common_1.UnauthorizedException('Phiên đăng nhập đã hết hạn');
        if (record.previous === hash && (record.grace ?? 0) < Date.now()) {
            await this.revoke(sid);
            throw new common_1.UnauthorizedException('Refresh token reused');
        }
        return { sid, record };
    }
    async rotate(token, sid) {
        const next = sid +
            '.' +
            (0, node_crypto_1.createHmac)('sha256', (0, security_config_1.jwtSecret)())
                .update('careops-refresh:' + token)
                .digest('hex');
        const now = Date.now();
        const oldHash = digest(token);
        const nextHash = digest(next);
        let accepted = false;
        if (this.usesRedis())
            accepted =
                Number(await this.command('EVAL', rotateScript, '1', key(sid), oldHash, nextHash, String(now), String(exports.SESSION_MAX_MS), String(exports.SESSION_IDLE_MS))) > 0;
        else {
            const r = memory.get(sid);
            if (r &&
                r.created + exports.SESSION_MAX_MS > now &&
                r.touched + exports.SESSION_IDLE_MS > now) {
                if (r.hash === oldHash) {
                    r.previous = oldHash;
                    r.grace = now + 15000;
                    r.hash = nextHash;
                    r.touched = now;
                    accepted = true;
                }
                else if (r.previous === oldHash) {
                    if ((r.grace ?? 0) >= now)
                        accepted = true;
                    else
                        memory.delete(sid);
                }
            }
        }
        if (!accepted)
            throw new common_1.UnauthorizedException('Phiên đăng nhập đã hết hạn');
        return next;
    }
    async listForUser(userId, currentSid) {
        const ids = new Set();
        if (this.usesRedis()) {
            const prefix = process.env.RATE_LIMIT_PREFIX ?? 'careops:';
            const index = prefix + 'session-user:' + userId;
            if (Number(await this.command('EXISTS', index + ':indexed')) === 0) {
                let cursor = '0', iterations = 0;
                do {
                    const response = (await this.command('SCAN', cursor, 'MATCH', prefix + 'session:*', 'COUNT', '200'));
                    cursor = String(response[0]);
                    for (const name of response[1]) {
                        const sid = name.slice((prefix + 'session:').length), r = await this.get(sid);
                        if (r?.userId === userId)
                            await this.command('SADD', index, sid);
                    }
                    if (++iterations > 500)
                        throw new common_1.ServiceUnavailableException('Session index is too large');
                } while (cursor !== '0');
                await this.command('SET', index + ':indexed', '1', 'PX', String(exports.SESSION_MAX_MS));
            }
            for (const id of (await this.command('SMEMBERS', index)))
                ids.add(id);
            await this.command('EXPIRE', index, String(exports.SESSION_MAX_MS / 1000));
        }
        else
            for (const [id, r] of memory)
                if (r.userId === userId)
                    ids.add(id);
        if (currentSid)
            ids.add(currentSid);
        const currentRecord = currentSid ? await this.get(currentSid) : null;
        const items = [];
        for (const id of ids) {
            const r = await this.get(id);
            if (r?.userId === userId)
                items.push({
                    id,
                    current: id === currentSid,
                    remembered: !!r.deviceId,
                    sameDeviceAsCurrent: !!r.deviceId &&
                        currentRecord?.userId === userId &&
                        currentRecord.deviceId === r.deviceId,
                    createdAt: new Date(r.created).toISOString(),
                    lastActiveAt: new Date(r.touched).toISOString(),
                    expiresAt: new Date(Math.min(r.created + exports.SESSION_MAX_MS, r.touched + exports.SESSION_IDLE_MS)).toISOString(),
                });
            else if (this.usesRedis())
                await this.command('SREM', (process.env.RATE_LIMIT_PREFIX ?? 'careops:') +
                    'session-user:' +
                    userId, id);
        }
        return items.sort((a, b) => b.lastActiveAt.localeCompare(a.lastActiveAt));
    }
    async revoke(sid) {
        if (this.usesRedis())
            await this.command('DEL', key(sid));
        else
            memory.delete(sid);
    }
};
exports.RefreshSessions = RefreshSessions;
exports.RefreshSessions = RefreshSessions = __decorate([
    (0, common_1.Injectable)()
], RefreshSessions);
//# sourceMappingURL=refresh-sessions.js.map