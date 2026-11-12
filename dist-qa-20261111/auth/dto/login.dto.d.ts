import { DeviceDto } from './device.dto';
export declare class LoginDto extends DeviceDto {
    rememberDevice?: boolean;
    email: string;
    password: string;
}
