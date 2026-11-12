import { Repository } from 'typeorm';
import { UsersService } from '../users/users.service';
import { RefreshSessions } from '../common/refresh-sessions';
import { TrustedDevices } from '../common/trusted-devices';
import { EmailService } from './email.service';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyLoginOtpDto } from './dto/verify-login-otp.dto';
import { InitialPasswordChangeDto } from './dto/initial-password-change.dto';
import { OtpTokenEntity } from './entities/otp-token.entity';
export declare class AuthService {
    private readonly usersService;
    private readonly emailService;
    private readonly otpRepository;
    private readonly sessions;
    private readonly devices;
    constructor(usersService: UsersService, emailService: EmailService, otpRepository: Repository<OtpTokenEntity>, sessions?: RefreshSessions, devices?: TrustedDevices);
    private generateOtp;
    private hashOtp;
    private setOtp;
    private consumeOtp;
    login(loginDto: LoginDto): Promise<{
        accessToken: string;
        refreshToken: string;
        sessionExpiresAt: number;
        user: {
            id: number;
            email: string;
            name: string;
            role: string;
            departmentId: number | null;
        };
    } | {
        message: string;
        email: string;
        requiresPasswordChange: boolean;
    } | {
        deviceToken: string;
        deviceExpiresAt: number;
        accessToken: string;
        refreshToken: string;
        sessionExpiresAt: number;
        user: {
            id: number;
            email: string;
            name: string;
            role: string;
            departmentId: number | null;
        };
        message?: undefined;
        email?: undefined;
        requiresPasswordChange?: undefined;
    } | {
        message: string;
        email: string;
        requiresPasswordChange?: undefined;
    }>;
    verifyLoginOtp(dto: VerifyLoginOtpDto): Promise<{
        passwordChangeRequired: boolean;
        passwordChangeToken: string;
    } | {
        deviceToken?: string | undefined;
        deviceExpiresAt?: number | undefined;
        accessToken: string;
        refreshToken: string;
        sessionExpiresAt: number;
        user: {
            id: number;
            email: string;
            name: string;
            role: string;
            departmentId: number | null;
        };
        passwordChangeRequired?: undefined;
        passwordChangeToken?: undefined;
    }>;
    private sessionResponse;
    refresh(refreshToken: string): Promise<{
        accessToken: string;
        refreshToken: string;
        sessionExpiresAt: number;
        user: {
            id: number;
            email: string;
            name: string;
            role: string;
            departmentId: number | null;
        };
    }>;
    deviceStatus(deviceToken?: string, userAgent?: string): Promise<{
        remembered: boolean;
        autoLogin: boolean;
        expiresAt?: undefined;
    } | {
        remembered: boolean;
        autoLogin: boolean;
        expiresAt: number;
    }>;
    resumeDevice(deviceToken?: string, userAgent?: string): Promise<{
        deviceToken: string;
        deviceExpiresAt: number;
        accessToken: string;
        refreshToken: string;
        sessionExpiresAt: number;
        user: {
            id: number;
            email: string;
            name: string;
            role: string;
            departmentId: number | null;
        };
    }>;
    forgetDevice(deviceToken?: string, userAgent?: string, refreshToken?: string): Promise<{
        message: string;
    }>;
    logout(refreshToken?: string, deviceToken?: string, userAgent?: string): Promise<{
        message: string;
    }>;
    forgotPassword(dto: ForgotPasswordDto): Promise<{
        message: string;
        email: string;
    }>;
    resetPassword(dto: ResetPasswordDto): Promise<{
        message: string;
        email: string;
    }>;
    completeInitialPasswordChange(dto: InitialPasswordChangeDto): Promise<{
        message: string;
    }>;
}
