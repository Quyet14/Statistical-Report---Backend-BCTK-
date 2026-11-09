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
import {
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  Min,
} from 'class-validator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { WorkService } from './work.service';
class ReviewDto {
  @IsIn(['submit', 'approve', 'reject', 'reopen']) action: string;
  @IsOptional() @IsString() @MaxLength(1000) reason?: string;
}
class ReviewerDto {
  @IsOptional() @IsInt() @Min(1) reviewerId?: number;
}
class TemplateDto {
  @IsString() @Length(1, 255) title: string;
  @IsInt() @Min(1) assigneeId: number;
  @IsOptional() @IsInt() @Min(1) reviewerId?: number;
  @IsIn(['daily', 'weekly', 'monthly']) cadence: string;
  @IsString() startDate: string;
  @IsOptional() @IsIn(['low', 'medium', 'high']) priority?: string;
  @IsOptional() @IsArray() @IsString({ each: true }) checklist?: string[];
  @IsOptional() @IsBoolean() active?: boolean;
}
@Controller('work')
@UseGuards(JwtAuthGuard, RolesGuard)
export class WorkController {
  constructor(private readonly work: WorkService) {}
  @Get('capabilities') capabilities() {
    return { enabled: this.work.enabled() };
  }
  @Get('tasks') page(@Req() req: any, @Query() query: any) {
    return this.work.page(req.user, query);
  }
  @Get('lookups') @Roles('admin', 'manager', 'leader') lookups(
    @Req() req: any,
  ) {
    return this.work.lookups(req.user);
  }
  @Get('activity') @Roles('admin', 'manager') activity(
    @Req() req: any,
    @Query() query: any,
  ) {
    return this.work.activity(req.user, query);
  }
  @Get('templates') @Roles('admin', 'manager', 'leader') templates(
    @Req() req: any,
  ) {
    return this.work.templates(req.user);
  }
  @Post('templates') @Roles('admin', 'manager', 'leader') createTemplate(
    @Req() req: any,
    @Body() dto: TemplateDto,
  ) {
    return this.work.saveTemplate(undefined, dto, req.user);
  }
  @Put('templates/:id') @Roles('admin', 'manager', 'leader') updateTemplate(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: any,
    @Body() dto: TemplateDto,
  ) {
    return this.work.saveTemplate(id, dto, req.user);
  }
  @Post('generate') @Roles('admin', 'manager', 'leader') generate(
    @Req() req: any,
  ) {
    return this.work.generateDue(req.user);
  }
  @Post('tasks/:id/reviewer') @Roles('admin', 'manager', 'leader') reviewer(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: any,
    @Body() dto: ReviewerDto,
  ) {
    return this.work.configureReview(id, dto.reviewerId, req.user);
  }
  @Post('tasks/:id/review') review(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: any,
    @Body() dto: ReviewDto,
  ) {
    return this.work.review(id, dto.action, dto.reason, req.user);
  }
  @Post('tasks/:id/restore') @Roles('admin', 'manager', 'leader') restore(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: any,
  ) {
    return this.work.restore(id, req.user);
  }
}
