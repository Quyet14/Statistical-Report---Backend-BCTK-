import type { Store } from 'express-rate-limit';
export declare function sessionRedisCommand(...args: string[]): Promise<any>;
export type RateLimitStores = {
    api: Store;
    authIp: Store;
    authEmail: Store;
};
export declare function redisStores(sendCommand: (...args: string[]) => Promise<any>, prefix?: string): RateLimitStores;
export declare function redisReconnectDelay(attempt: number): number;
export declare function connectRateLimitStores(): Promise<{
    stores: undefined;
    ready: () => boolean;
    close: () => Promise<void>;
} | {
    stores: RateLimitStores;
    ready: () => boolean;
    close: () => Promise<void>;
}>;
