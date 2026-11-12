import {
  IsIn,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  Min,
} from 'class-validator';

export const ADVANCED_KINDS = [
  'sop',
  'shift',
  'training',
  'inspection',
  'okr',
  'automation',
  'survey',
] as const;

export type AdvancedKind = (typeof ADVANCED_KINDS)[number];

export class SaveAdvancedRecordDto {
  @IsIn(ADVANCED_KINDS)
  kind: AdvancedKind;

  @IsInt()
  @Min(1)
  departmentId: number;

  @IsOptional()
  @IsInt()
  @Min(1)
  ownerId?: number;

  @IsString()
  @Length(1, 200)
  title: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  titleEn?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  description?: string;

  @IsOptional()
  @IsString()
  @MaxLength(4000)
  descriptionEn?: string;

  @IsObject()
  payload: Record<string, unknown>;

  @IsOptional()
  @IsIn(['draft', 'published', 'paused', 'completed', 'closed'])
  status?: string;
}

export class SubmitSurveyResponseDto {
  @IsObject()
  answers: Record<string, unknown>;
}
