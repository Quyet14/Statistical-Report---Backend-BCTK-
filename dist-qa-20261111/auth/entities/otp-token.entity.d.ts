export declare class OtpTokenEntity {
    id: number;
    email: string;
    otp: string;
    purpose: 'login' | 'reset-password';
    expiresAt: Date;
    createdAt: Date;
}
