export declare const DEVICE_MAX_MS: number;
type Device = {
    userId: number;
    email: string;
    version: number;
    agent: string;
    hash: string;
    previous?: string;
    grace?: number;
    autoLogin: boolean;
    expires: number;
};
export declare class TrustedDevices {
    private redis;
    private command;
    create(user: {
        id: number;
        email: string;
        tokenVersion?: number;
    }, agent: string): Promise<{
        id: `${string}-${string}-${string}-${string}-${string}`;
        token: string;
        record: Device;
    }>;
    get(id: string): Promise<Device | null>;
    inspect(token: string | undefined, agent: string): Promise<{
        id: string;
        record: Device;
    } | null>;
    change(token: string, agent: string, action: 'resume' | 'login' | 'disable' | 'forget', autoLogin?: boolean): Promise<{
        id: string;
        token: string;
        record: Device;
    } | null>;
    revoke(id: string): Promise<void>;
}
export {};
