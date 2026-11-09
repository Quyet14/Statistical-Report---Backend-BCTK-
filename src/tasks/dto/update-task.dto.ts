import {
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsInt,
  Min,
  MaxLength,
} from 'class-validator';

export class UpdateTaskDto {
  @IsOptional() @IsInt() @Min(1) reviewerId?: number;
  @IsOptional()
  @IsString()
  title?: string;

  @IsOptional()
  @IsNumber()
  assigneeId?: number;

  @IsOptional()
  dueDate?: string;

  @IsOptional()
  @IsEnum(['low', 'medium', 'high'])
  priority?: 'low' | 'medium' | 'high';

  @IsOptional()
  @IsBoolean()
  isRecurring?: boolean;

  @IsOptional()
  @IsEnum(['todo', 'doing', 'done'])
  status?: 'todo' | 'doing' | 'done';

  @IsOptional()
  @IsNumber()
  progress?: number;
}
