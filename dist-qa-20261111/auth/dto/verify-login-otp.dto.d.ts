import { DeviceDto } from './device.dto';
export declare class VerifyLoginOtpDto extends DeviceDto {
    rememberDevice?: boolean;
    email: string;
    otp: string;
}
