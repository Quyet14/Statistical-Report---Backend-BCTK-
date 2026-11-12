import { INestApplication } from '@nestjs/common';
import type { RateLimitStores } from './rate-limit-stores';
export declare function configureSecurity(app: INestApplication, stores?: RateLimitStores, ready?: () => boolean): void;
