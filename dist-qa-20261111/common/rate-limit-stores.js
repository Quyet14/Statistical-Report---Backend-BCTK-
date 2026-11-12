"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.sessionRedisCommand = sessionRedisCommand;
exports.redisStores = redisStores;
exports.redisReconnectDelay = redisReconnectDelay;
exports.connectRateLimitStores = connectRateLimitStores;
const common_1 = require("@nestjs/common");
const rate_limit_redis_1 = require("rate-limit-redis");
const redis_1 = require("redis");
const node_crypto_1 = require("node:crypto");
let activeSessionCommand;
async function sessionRedisCommand(...args) {
    if (!activeSessionCommand)
        throw new Error('Session Redis unavailable');
    return activeSessionCommand(...args);
}
function redisStores(sendCommand, prefix = 'careops:') {
    return {
        api: new rate_limit_redis_1.RedisStore({ sendCommand, prefix: `${prefix}api:` }),
        authIp: new rate_limit_redis_1.RedisStore({ sendCommand, prefix: `${prefix}auth-ip:` }),
        authEmail: new rate_limit_redis_1.RedisStore({ sendCommand, prefix: `${prefix}auth-email:` }),
    };
}
function redisReconnectDelay(attempt) {
    return Math.min(250 * 2 ** Math.min(attempt, 5), 5000) + (0, node_crypto_1.randomInt)(0, 251);
}
async function connectRateLimitStores() {
    const url = process.env.RATE_LIMIT_REDIS_URL;
    if (!url) {
        if (process.env.NODE_ENV === 'production')
            throw new Error('Production requires RATE_LIMIT_REDIS_URL');
        return { stores: undefined, ready: () => true, close: async () => { } };
    }
    const client = (0, redis_1.createClient)({
        url,
        disableOfflineQueue: true,
        commandsQueueMaxLength: 1000,
        socket: { connectTimeout: 5000, reconnectStrategy: redisReconnectDelay },
    });
    let lastErrorLog = 0;
    client.on('error', () => {
        if (Date.now() - lastErrorLog >= 15000) {
            lastErrorLog = Date.now();
            common_1.Logger.error('Rate limit Redis unavailable; requests fail closed while reconnecting', 'RateLimit');
        }
    });
    client.on('ready', () => {
        if (lastErrorLog)
            common_1.Logger.log('Rate limit Redis connection restored', 'RateLimit');
        lastErrorLog = 0;
    });
    let startupTimer;
    try {
        await Promise.race([
            client.connect(),
            new Promise((_, reject) => {
                startupTimer = setTimeout(() => reject(new Error('Redis startup timeout')), 10000);
            }),
        ]);
    }
    catch {
        if (client.isOpen)
            client.destroy();
        throw new Error('Cannot initialize rate limit Redis within startup deadline');
    }
    finally {
        clearTimeout(startupTimer);
    }
    const sendCommand = async (...args) => {
        if (!client.isReady)
            throw new Error('Rate limit store unavailable');
        return client.sendCommand(args, { timeout: 3000 });
    };
    activeSessionCommand = sendCommand;
    return {
        stores: redisStores(sendCommand, process.env.RATE_LIMIT_PREFIX ?? 'careops:'),
        ready: () => client.isReady,
        close: async () => {
            activeSessionCommand = undefined;
            if (!client.isOpen)
                return;
            if (client.isReady)
                await client.close();
            else
                client.destroy();
        },
    };
}
//# sourceMappingURL=rate-limit-stores.js.map