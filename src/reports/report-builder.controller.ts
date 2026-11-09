import {
  Body,
  Controller,
  Get,
  Injectable,
  OnModuleDestroy,
  OnModuleInit,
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
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Max,
  MaxLength,
  Min,
  MinLength,
  ValidateNested,
} from 'class-validator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { ReportBuilderService, builderEnabled } from './report-builder.service';
class ConfigDto {
  @IsIn(['day', 'week', 'month', 'quarter', 'year']) period: string;
  @IsIn(['company', 'department', 'branch', 'user']) scope: string;
  @IsOptional() @IsInt() @Min(1) scopeId?: number;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(9)
  @ArrayUnique()
  @IsIn(
    [
      'id',
      'title',
      'assignee',
      'department',
      'status',
      'priority',
      'dueDate',
      'progress',
      'completedAt',
    ],
    { each: true },
  )
  columns: string[];
  @IsOptional() @IsIn(['todo', 'doing', 'done']) status?: string;
  @IsOptional() @IsIn(['low', 'medium', 'high']) priority?: string;
}
class TemplateDto {
  @IsString() @MinLength(3) @MaxLength(160) title: string;
  @ValidateNested() @Type(() => ConfigDto) config: ConfigDto;
  @IsOptional() @IsInt() @Min(1) version?: number;
  @IsOptional() @IsBoolean() active?: boolean;
}
class ScheduleDto {
  @IsInt() @Min(1) templateId: number;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  recipients: number[];
  @IsInt() @Min(0) @Max(23) hourVN: number;
  @IsBoolean() active: boolean;
  @IsOptional() @IsInt() @Min(1) version?: number;
}
@Controller('reports/builder')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class ReportBuilderController {
  constructor(private readonly service: ReportBuilderService) {}
  @Get('capabilities') capabilities() {
    return { enabled: builderEnabled() };
  }
  @Get('templates') list(@Req() req: any) {
    return this.service.list(req.user);
  }
  @Post('templates') create(@Body() dto: TemplateDto, @Req() req: any) {
    return this.service.save(null, dto, req.user);
  }
  @Put('templates/:id') update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: TemplateDto,
    @Req() req: any,
  ) {
    return this.service.save(id, dto, req.user);
  }
  @Get('templates/:id/preview') preview(
    @Param('id', ParseIntPipe) id: number,
    @Query('date') date: string | undefined,
    @Query('page') page = '1',
    @Req() req: any,
  ) {
    return this.service.preview(id, date, Number(page), req.user);
  }
  @Get('templates/:id/export') export(
    @Param('id', ParseIntPipe) id: number,
    @Query('date') date: string | undefined,
    @Req() req: any,
  ) {
    return this.service.preview(id, date, 1, req.user, true);
  }
  @Get('schedules') schedules(@Req() req: any) {
    return this.service.schedules(req.user);
  }
  @Post('schedules') schedule(@Body() dto: ScheduleDto, @Req() req: any) {
    return this.service.saveSchedule(null, dto, req.user);
  }
  @Put('schedules/:id') updateSchedule(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ScheduleDto,
    @Req() req: any,
  ) {
    return this.service.saveSchedule(id, dto, req.user);
  }
}
@Injectable()
export class ReportDeliveryWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private running = false;
  constructor(private readonly service: ReportBuilderService) {}
  onModuleInit() {
    this.timer = setInterval(() => {
      if (this.running) return;
      this.running = true;
      void this.service
        .tick()
        .catch(() => {
          console.error(
            'CareOps scheduled report worker failed; no payload logged.',
          );
        })
        .finally(() => {
          this.running = false;
        });
    }, 60000);
    this.timer.unref();
  }
  onModuleDestroy() {
    if (this.timer) clearInterval(this.timer);
  }
}
