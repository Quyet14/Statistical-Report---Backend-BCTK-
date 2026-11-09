import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Type } from 'class-transformer';
import {
  IsIn,
  IsDefined,
  IsInt,
  IsNumber,
  IsString,
  Length,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { KpiPolicyService } from './kpi-policy.service';
import { KpiService } from './kpi.service';
class ConfigDto {
  @IsNumber() @Min(0) @Max(100) completionWeight: number;
  @IsNumber() @Min(0) @Max(100) onTimeWeight: number;
  @IsNumber() @Min(0) @Max(100) volumeWeight: number;
  @IsNumber() @Min(0) @Max(100000) target: number;
  @IsNumber() @Min(0.25) @Max(10) low: number;
  @IsNumber() @Min(0.25) @Max(10) medium: number;
  @IsNumber() @Min(0.25) @Max(10) high: number;
}
class PolicyDto {
  @IsString() @Length(1, 150) title: string;
  @IsInt() @Min(0) departmentId: number;
  @IsString() @MaxLength(100) position: string;
  @IsIn(['week', 'month', 'quarter', 'year']) periodType:
    'week' | 'month' | 'quarter' | 'year';
  @IsString() effectiveFrom: string;
  @IsDefined()
  @ValidateNested()
  @Type(() => ConfigDto)
  config: ConfigDto;
}
class PositionDto {
  @IsString() @MaxLength(100) position: string;
}
class FreezeDto {
  @IsIn(['week', 'month', 'quarter', 'year']) period:
    'week' | 'month' | 'quarter' | 'year';
  @IsString() date: string;
}
@Controller('kpi')
@UseGuards(JwtAuthGuard, RolesGuard)
export class KpiPolicyController {
  constructor(
    private readonly policies: KpiPolicyService,
    private readonly kpi: KpiService,
  ) {}
  @Get('capabilities') capabilities() {
    return {
      policies: this.policies.enabled(),
      history: this.policies.enabled(),
    };
  }
  @Get('policies') @Roles('admin', 'manager') list(@Req() req: any) {
    return this.policies.list(req.user);
  }
  @Post('policies') @Roles('admin', 'manager') save(
    @Req() req: any,
    @Body() dto: PolicyDto,
  ) {
    return this.policies.save(req.user, dto);
  }
  @Put('assignments/:id') @Roles('admin', 'manager') assign(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: PositionDto,
  ) {
    return this.policies.assign(req.user, id, dto.position);
  }
  @Get('history/:id') async history(
    @Req() req: any,
    @Param('id', ParseIntPipe) id: number,
  ) {
    await this.kpi.getUserKpi(id, 'month', req.user);
    return this.policies.history(id);
  }
  @Post('snapshots') @Roles('admin') async freeze(
    @Req() req: any,
    @Body() dto: FreezeDto,
  ) {
    const rows = await this.kpi.getRanking(dto.period, req.user, dto.date);
    return this.policies.freeze(req.user, dto.period, dto.date, rows);
  }
}
