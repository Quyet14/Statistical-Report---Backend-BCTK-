import { AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import { RefreshSessions } from '../common/refresh-sessions';
import { TrustedDevices } from '../common/trusted-devices';
export declare class AccountSessionsController {
    private readonly sessions;
    private readonly devices;
    constructor(sessions: RefreshSessions, devices: TrustedDevices);
    private ready;
    capabilities(): {
        enabled: boolean;
    };
    list(req: {
        user: AuthenticatedUser;
    }): Promise<{
        items: {
            id: string;
            current: boolean;
            remembered: boolean;
            sameDeviceAsCurrent: boolean;
            createdAt: string;
            lastActiveAt: string;
            expiresAt: string;
        }[];
    }>;
    revoke(id: string, req: {
        user: AuthenticatedUser;
    }): Promise<{
        revoked: boolean;
        current: boolean;
    }>;
}
