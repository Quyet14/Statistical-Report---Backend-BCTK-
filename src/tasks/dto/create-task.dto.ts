import {
  IsArray,
  IsBoolean,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  IsInt,
  Min,
  MaxLength,
} from 'class-validator';

export class CreateTaskDto {
  @IsOptional() @IsInt() @Min(1) reviewerId?: number;
  @IsString()
  title: string;

  @IsNumber()
  assigneeId: number;

  @IsOptional()
  dueDate?: string;

  @IsEnum(['low', 'medium', 'high'])
  priority: 'low' | 'medium' | 'high';

  @IsBoolean()
  isRecurring: boolean;

  @IsOptional()
  @IsEnum(['todo', 'doing', 'done'])
  status?: 'todo' | 'doing' | 'done';

  @IsOptional()
  @IsNumber()
  progress?: number;

  @IsOptional()
  @IsArray()
  @IsString({ each: true })
  checklist?: string[];
}
