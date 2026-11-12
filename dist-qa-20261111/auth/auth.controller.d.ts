import { AuthService } from './auth.service';
import { RefreshSessionDto } from './dto/refresh-session.dto';
import { DeviceDto, DeviceLogoutDto } from './dto/device.dto';
import { ForgotPasswordDto } from './dto/forgot-password.dto';
import { LoginDto } from './dto/login.dto';
import { ResetPasswordDto } from './dto/reset-password.dto';
import { VerifyLoginOtpDto } from './dto/verify-login-otp.dto';
import { InitialPasswordChangeDto } from './dto/initial-password-change.dto';
import type { AuthenticatedUser } from '../common/guards/jwt-auth.guard';
export declare class AuthController {
    private readonly authService;
    constructor(authService: AuthService);
    me(req: {
        user: AuthenticatedUser;
    }): {
        id: number;
        name: string;
        email: string;
        role: "admin" | "manager" | "staff" | "leader" | "viewer";
        departmentId: number | null;
    };
    refresh(dto: RefreshSessionDto): Promise<{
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
    logout(dto: DeviceLogoutDto): Promise<{
        message: string;
    }>;
    endSession(dto: RefreshSessionDto): Promise<{
        message: string;
    }>;
    deviceStatus(dto: DeviceDto): Promise<{
        remembered: boolean;
        autoLogin: boolean;
        expiresAt?: undefined;
    } | {
        remembered: boolean;
        autoLogin: boolean;
        expiresAt: number;
    }>;
    resumeDevice(dto: DeviceDto): Promise<{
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
    forgetDevice(dto: DeviceLogoutDto): Promise<{
        message: string;
    }>;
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
    forgotPassword(dto: ForgotPasswordDto): Promise<{
        message: string;
        email: string;
    }>;
    resetPassword(dto: ResetPasswordDto): Promise<{
        message: string;
        email: string;
    }>;
    initialPasswordChange(dto: InitialPasswordChangeDto): Promise<{
        message: string;
    }>;
}
