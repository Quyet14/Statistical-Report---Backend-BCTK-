import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  Min,
  Matches,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';

const datePattern = /^\d{4}-\d{2}-\d{2}$/;

export class CreateDepartmentRequestDto {
  @IsOptional() @IsInt() @Min(1) sourceDepartmentId?: number;
  @IsInt() @Min(1) targetDepartmentId: number;
  @IsInt() @Min(1) assigneeId: number;
  @IsString() @Length(1, 255) title: string;
  @IsOptional() @IsString() @MaxLength(4000) description?: string;
  @IsString() @Matches(datePattern) dueDate: string;
  @IsOptional() @IsIn(['low', 'medium', 'high']) priority?: string;
}

export class RequestStatusDto {
  @IsIn(['accepted', 'in_progress', 'completed', 'rejected', 'cancelled'])
  status: string;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class CreateIncidentDto {
  @IsInt() @Min(1) taskId: number;
  @IsInt() @Min(1) checklistItemId: number;
  @IsInt() @Min(1) assigneeId: number;
  @IsString() @Length(1, 255) title: string;
  @IsString() @Length(3, 4000) description: string;
  @IsIn(['low', 'medium', 'high', 'critical']) severity: string;
  @IsString() @Matches(datePattern) dueDate: string;
}

export class IncidentStatusDto {
  @IsIn(['in_progress', 'resolved', 'closed']) status: string;
  @IsOptional() @IsString() @MaxLength(1000) resolutionNote?: string;
}

export class EquipmentDto {
  @IsInt() @Min(1) departmentId: number;
  @IsInt() @Min(1) assigneeId: number;
  @IsString() @Length(1, 80) assetCode: string;
  @IsString() @Length(1, 255) name: string;
  @IsOptional() @IsString() @MaxLength(255) location?: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @IsString({ each: true })
  checklist: string[];
  @IsIn(['daily', 'weekly', 'monthly']) inspectionCadence: string;
  @IsString() @Matches(datePattern) nextInspectionDate: string;
  @IsOptional()
  @IsIn(['none', 'daily', 'weekly', 'monthly'])
  maintenanceCadence?: string;
  @IsOptional() @IsString() @Matches(datePattern) nextMaintenanceDate?: string;
  @IsOptional() @IsBoolean() active?: boolean;
}

export class InspectionResultDto {
  @IsInt() @Min(1) itemIndex: number;
  @IsBoolean() passed: boolean;
  @IsOptional() @IsString() @MaxLength(1000) note?: string;
}

export class CreateInspectionDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => InspectionResultDto)
  results: InspectionResultDto[];
  @IsOptional() @IsString() @MaxLength(2000) notes?: string;
}

export class EquipmentMaintenanceDto {
  @IsString() @Length(3, 2000) notes: string;
}
