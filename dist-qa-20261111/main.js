"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const core_1 = require("@nestjs/core");
const app_module_1 = require("./app.module");
const configure_security_1 = require("./common/configure-security");
const rate_limit_stores_1 = require("./common/rate-limit-stores");
async function bootstrap() {
    const app = await core_1.NestFactory.create(app_module_1.AppModule);
    app.setGlobalPrefix('api');
    let limits;
    try {
        limits = await (0, rate_limit_stores_1.connectRateLimitStores)();
    }
    catch (error) {
        await app.close();
        throw error;
    }
    (0, configure_security_1.configureSecurity)(app, limits.stores, limits.ready);
    app.getHttpServer().once('close', () => {
        void limits.close();
    });
    app.enableShutdownHooks();
    await app.listen(process.env.PORT ?? 3010, process.env.HOST ?? '127.0.0.1');
}
bootstrap();
//# sourceMappingURL=main.js.map