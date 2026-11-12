"use strict";
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.configureSecurity = configureSecurity;
const common_1 = require("@nestjs/common");
const helmet_1 = __importDefault(require("helmet"));
const express_rate_limit_1 = require("express-rate-limit");
const trusted_client_1 = require("./trusted-client");
const node_crypto_1 = require("node:crypto");
function configureSecurity(app, stores, ready = () => true) {
    const expressApp = app;
    expressApp.disable('x-powered-by');
    app.use((_req, res, next) => {
        res.setHeader('X-CareOps-Backend', 'nest-v1');
        next();
    });
    expressApp.set('trust proxy', process.env.TRUSTED_PROXIES?.split(',')
        .map((ip) => ip.trim())
        .filter(Boolean) ?? false);
    app.use((0, helmet_1.default)({
        contentSecurityPolicy: {
            directives: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
        },
        strictTransportSecurity: process.env.NODE_ENV === 'production'
            ? { maxAge: 31536000, includeSubDomains: true }
            : false,
        frameguard: { action: 'deny' },
        referrerPolicy: { policy: 'no-referrer' },
    }));
    app.enableCors({
        origin: (process.env.CORS_ORIGINS ?? 'http://localhost:3000')
            .split(',')
            .map((origin) => origin.trim())
            .filter(Boolean),
        credentials: false,
        methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
        allowedHeaders: ['Content-Type', 'Authorization'],
    });
    app.use((req, res, next) => {
        if (req.method === 'GET' && req.url === '/health/ready')
            return res.status(ready() ? 200 : 503).json({ ready: ready() });
        if (!ready())
            return res.status(503).json({ message: 'Rate limit store unavailable' });
        next();
    });
    app.use((0, trusted_client_1.trustedClientMiddleware)(process.env.BFF_PROXY_SECRET));
    expressApp.useBodyParser('json', { limit: '64kb' });
    expressApp.useBodyParser('urlencoded', { limit: '64kb', extended: false });
    app.use('/api', (0, express_rate_limit_1.rateLimit)({
        windowMs: 60_000,
        limit: 120,
        store: stores?.api,
        keyGenerator: (req) => (0, express_rate_limit_1.ipKeyGenerator)(req.careopsClientIp ??
            req.ip ??
            req.socket.remoteAddress ??
            'unknown'),
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        passOnStoreError: false,
    }));
    app.use('/api/auth', (0, express_rate_limit_1.rateLimit)({
        windowMs: 60_000,
        limit: 10,
        store: stores?.authIp,
        keyGenerator: (req) => (0, express_rate_limit_1.ipKeyGenerator)(req.careopsClientIp ??
            req.ip ??
            req.socket.remoteAddress ??
            'unknown'),
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        passOnStoreError: false,
        skip: (req) => req.method === 'GET' || req.method === 'OPTIONS',
    }));
    app.use('/api/auth', (0, express_rate_limit_1.rateLimit)({
        windowMs: 5 * 60_000,
        limit: 10,
        store: stores?.authEmail,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        passOnStoreError: false,
        skip: (req) => req.method === 'GET' ||
            req.method === 'OPTIONS' ||
            typeof req.body?.email !==
                'string',
        keyGenerator: (req) => {
            const body = req.body;
            return (0, node_crypto_1.createHash)('sha256')
                .update(String(body?.email ?? '')
                .trim()
                .toLowerCase())
                .digest('hex');
        },
    }));
    app.useGlobalPipes(new common_1.ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
        validationError: { target: false, value: false },
    }));
}
//# sourceMappingURL=configure-security.js.map