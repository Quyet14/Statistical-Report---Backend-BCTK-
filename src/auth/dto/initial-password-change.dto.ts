import { IsJWT, IsString, MinLength } from 'class-validator';

export class InitialPasswordChangeDto {
  @IsJWT()
  passwordChangeToken: string;

  @IsString()
  @MinLength(12)
  newPassword: string;
}
