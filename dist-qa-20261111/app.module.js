"use strict";
var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.AppModule = void 0;
const organization_module_1 = require("./organization/organization.module");
const advanced_operations_module_1 = require("./advanced-operations/advanced-operations.module");
const common_1 = require("@nestjs/common");
const config_1 = require("@nestjs/config");
const typeorm_1 = require("@nestjs/typeorm");
const app_controller_1 = require("./app.controller");
const app_service_1 = require("./app.service");
const auth_module_1 = require("./auth/auth.module");
const branches_module_1 = require("./branches/branches.module");
const departments_module_1 = require("./departments/departments.module");
const kpi_module_1 = require("./kpi/kpi.module");
const reports_module_1 = require("./reports/reports.module");
const task_logs_module_1 = require("./task-logs/task-logs.module");
const tasks_module_1 = require("./tasks/tasks.module");
const users_module_1 = require("./users/users.module");
const notifications_module_1 = require("./notifications/notifications.module");
const security_config_1 = require("./common/security-config");
const i18n_module_1 = require("./i18n/i18n.module");
let AppModule = class AppModule {
};
exports.AppModule = AppModule;
exports.AppModule = AppModule = __decorate([
    (0, common_1.Module)({
        imports: [
            config_1.ConfigModule.forRoot({
                isGlobal: true,
                validate: security_config_1.validateSecurityEnvironment,
            }),
            typeorm_1.TypeOrmModule.forRootAsync({
                imports: [config_1.ConfigModule],
                inject: [config_1.ConfigService],
                useFactory: (configService) => ({
                    type: 'mysql',
                    host: configService.get('DB_HOST'),
                    port: Number(configService.get('DB_PORT')),
                    username: configService.get('DB_USERNAME'),
                    password: configService.get('DB_PASSWORD'),
                    database: configService.get('DB_DATABASE') ??
                        configService.get('DB_NAME'),
                    autoLoadEntities: true,
                    synchronize: configService.get('DB_SYNCHRONIZE') === 'true',
                    logging: false,
                }),
            }),
            auth_module_1.AuthModule,
            users_module_1.UsersModule,
            branches_module_1.BranchesModule,
            departments_module_1.DepartmentsModule,
            tasks_module_1.TasksModule,
            task_logs_module_1.TaskLogsModule,
            kpi_module_1.KpiModule,
            reports_module_1.ReportsModule,
            notifications_module_1.NotificationsModule,
            i18n_module_1.I18nModule,
            organization_module_1.OrganizationModule,
            advanced_operations_module_1.AdvancedOperationsModule,
        ],
        controllers: [app_controller_1.AppController],
        providers: [app_service_1.AppService],
    })
], AppModule);
//# sourceMappingURL=app.module.js.map