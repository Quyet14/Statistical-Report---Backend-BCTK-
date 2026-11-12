"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.TrustedDevices = exports.DEVICE_MAX_MS = void 0;
const common_1 = require("@nestjs/common");
const node_crypto_1 = require("node:crypto");
const rate_limit_stores_1 = require("./rate-limit-stores");
const security_config_1 = require("./security-config");
exports.DEVICE_MAX_MS = 30 * 24 * 60 * 60_000;
const memory = new Map();
const hash = (s) => (0, node_crypto_1.createHash)('sha256').update(s).digest('hex');
const key = (id) => (process.env.RATE_LIMIT_PREFIX ?? 'careops:') + 'device:' + id;
const mutation = `
local text = redis.call('GET', KEYS[1]); if not text then return '' end
local r = cjson.decode(text); local now = tonumber(ARGV[3]);
if r.expires <= now then redis.call('DEL', KEYS[1]); return '' end
if r.agent ~= ARGV[4] then return '' end
if r.hash ~= ARGV[1] then
 if r.previous ~= ARGV[1] then return '' end
 if r.grace < now then redis.call('DEL', KEYS[1]); return '' end
end
if ARGV[5] == 'forget' then redis.call('DEL', KEYS[1]); return 'forgotten' end
if ARGV[5] == 'resume' and not r.autoLogin then return '' end
if ARGV[5] == 'disable' then r.autoLogin = false
else
 if r.hash == ARGV[1] then r.previous = r.hash; r.grace = now + 15000; r.hash = ARGV[2] end
 if ARGV[6] ~= 'preserve' then r.autoLogin = ARGV[6] == 'true' end
end
local result = cjson.encode(r); redis.call('SET', KEYS[1], result, 'PX', r.expires - now); return result
`;
let TrustedDevices = class TrustedDevices {
    redis() {
        if (!process.env.RATE_LIMIT_REDIS_URL &&
            process.env.NODE_ENV === 'production')
            throw new common_1.ServiceUnavailableException('Device store unavailable');
        return !!process.env.RATE_LIMIT_REDIS_URL;
    }
    async command(...args) {
        try {
            return await (0, rate_limit_stores_1.sessionRedisCommand)(...args);
        }
        catch {
            throw new common_1.ServiceUnavailableException('Device store unavailable');
        }
    }
    async create(user, agent) {
        const id = (0, node_crypto_1.randomUUID)();
        const token = id + '.' + (0, node_crypto_1.randomBytes)(32).toString('hex');
        const record = {
            userId: user.id,
            email: user.email,
            version: user.tokenVersion ?? 0,
            agent: hash(agent),
            hash: hash(token),
            autoLogin: true,
            expires: Date.now() + exports.DEVICE_MAX_MS,
        };
        if (this.redis())
            await this.command('SET', key(id), JSON.stringify(record), 'PX', String(exports.DEVICE_MAX_MS));
        else {
            for (const [old, r] of memory)
                if (r.expires <= Date.now())
                    memory.delete(old);
            memory.set(id, record);
        }
        return { id, token, record };
    }
    async get(id) {
        if (!/^[a-f0-9-]{36}$/.test(id))
            return null;
        const value = this.redis() ? await this.command('GET', key(id)) : null;
        const record = this.redis()
            ? value
                ? JSON.parse(String(value))
                : undefined
            : memory.get(id);
        if (!record || record.expires <= Date.now())
            return null;
        return record;
    }
    async inspect(token, agent) {
        if (!token || !/^[a-f0-9-]{36}\.[a-f0-9]{64}$/.test(token))
            return null;
        const id = token.split('.')[0];
        const record = await this.get(id);
        const value = hash(token);
        if (!record ||
            record.agent !== hash(agent) ||
            (record.hash !== value && record.previous !== value))
            return null;
        if (record.previous === value && (record.grace ?? 0) < Date.now()) {
            await this.revoke(id);
            return null;
        }
        return { id, record };
    }
    async change(token, agent, action, autoLogin) {
        const proof = await this.inspect(token, agent);
        if (!proof)
            return null;
        const next = proof.id +
            '.' +
            (0, node_crypto_1.createHmac)('sha256', (0, security_config_1.jwtSecret)())
                .update('careops-device:' + token)
                .digest('hex');
        const now = Date.now();
        const oldHash = hash(token);
        const newHash = hash(next);
        let record = null;
        if (this.redis()) {
            const result = await this.command('EVAL', mutation, '1', key(proof.id), oldHash, newHash, String(now), hash(agent), action, autoLogin === undefined ? 'preserve' : String(autoLogin));
            if (result && result !== 'forgotten')
                record = JSON.parse(String(result));
        }
        else {
            const r = memory.get(proof.id);
            if (r &&
                r.expires > now &&
                (r.hash === oldHash ||
                    (r.previous === oldHash && (r.grace ?? 0) >= now))) {
                if (action === 'forget')
                    memory.delete(proof.id);
                else if (action !== 'resume' || r.autoLogin) {
                    if (action === 'disable')
                        r.autoLogin = false;
                    else {
                        if (r.hash === oldHash) {
                            r.previous = r.hash;
                            r.grace = now + 15000;
                            r.hash = newHash;
                        }
                        if (autoLogin !== undefined)
                            r.autoLogin = autoLogin;
                    }
                    record = r;
                }
            }
        }
        return record ? { id: proof.id, token: next, record } : null;
    }
    async revoke(id) {
        if (this.redis())
            await this.command('DEL', key(id));
        else
            memory.delete(id);
    }
};
exports.TrustedDevices = TrustedDevices;
exports.TrustedDevices = TrustedDevices = __decorate([
    (0, common_1.Injectable)()
], TrustedDevices);
//# sourceMappingURL=trusted-devices.js.map