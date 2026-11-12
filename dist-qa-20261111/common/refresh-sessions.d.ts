export declare const SESSION_IDLE_MS: number;
export declare const SESSION_MAX_MS: number;
type Record = {
    deviceId?: string;
    email: string;
    userId: number;
    version: number;
    hash: string;
    previous?: string;
    grace?: number;
    created: number;
    touched: number;
};
export declare class RefreshSessions {
    private command;
    private usesRedis;
    create(user: {
        id: number;
        email: string;
        tokenVersion?: number;
    }, deviceId?: string): Promise<{
        sid: `${string}-${string}-${string}-${string}-${string}`;
        refreshToken: string;
        record: Record;
    }>;
    get(sid: string): Promise<Record | null>;
    inspect(token: string): Promise<{
        sid: string;
        record: Record;
    }>;
    rotate(token: string, sid: string): Promise<string>;
    listForUser(userId: number, currentSid?: string): Promise<{
        id: string;
        current: boolean;
        remembered: boolean;
        sameDeviceAsCurrent: boolean;
        createdAt: string;
        lastActiveAt: string;
        expiresAt: string;
    }[]>;
    revoke(sid: string): Promise<void>;
}
export {};
