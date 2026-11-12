"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.trustedClientMiddleware = trustedClientMiddleware;
const node_crypto_1 = require("node:crypto");
const node_net_1 = require("node:net");
function trustedClientMiddleware(secret) {
    if (secret && Buffer.byteLength(secret) < 32)
        throw new Error('BFF_PROXY_SECRET must contain at least 32 bytes');
    return (req, res, next) => {
        if (!secret)
            return next();
        const ip = req.get('X-CareOps-Client-IP') ?? '';
        const at = req.get('X-CareOps-Forwarded-At') ?? '';
        const supplied = req.get('X-CareOps-Forwarded-Signature') ?? '';
        if (!(0, node_net_1.isIP)(ip) ||
            !/^\d+$/.test(at) ||
            Math.abs(Date.now() - Number(at)) > 30000 ||
            !/^[a-f0-9]{64}$/.test(supplied))
            return res.status(403).json({ message: 'Untrusted frontend proxy' });
        const message = JSON.stringify([req.method, req.originalUrl, ip, at]);
        const expected = (0, node_crypto_1.createHmac)('sha256', secret).update(message).digest();
        if (!(0, node_crypto_1.timingSafeEqual)(Buffer.from(supplied, 'hex'), expected))
            return res.status(403).json({ message: 'Untrusted frontend proxy' });
        req.careopsClientIp = ip;
        next();
    };
}
//# sourceMappingURL=trusted-client.js.map