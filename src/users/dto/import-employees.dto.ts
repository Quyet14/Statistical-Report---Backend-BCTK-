import { IsString, MinLength } from 'class-validator';

export class ImportEmployeesDto {
  @IsString()
  @MinLength(12)
  password: string;
}
