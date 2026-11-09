import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import type { AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import {
  SaveAdvancedRecordDto,
  SubmitSurveyResponseDto,
} from './advanced-operations.dto';
import { AdvancedOperationsService } from './advanced-operations.service';

@Controller('advanced-operations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class AdvancedOperationsController {
  constructor(private readonly operations: AdvancedOperationsService) {}

  @Get('capabilities')
  capabilities() {
    return this.operations.capabilities();
  }

  @Get('alerts')
  alerts(@Req() req: { user: AuthenticatedUser }) {
    return this.operations.alerts(req.user);
  }

  @Patch('alerts/:id/read')
  markAlertAsRead(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.operations.markAlertAsRead(id, req.user);
  }

  @Get()
  list(@Req() req: { user: AuthenticatedUser }, @Query('kind') kind?: string) {
    return this.operations.list(req.user, kind);
  }

  @Post()
  @Roles('admin', 'manager')
  create(
    @Req() req: { user: AuthenticatedUser },
    @Body() dto: SaveAdvancedRecordDto,
  ) {
    return this.operations.save(undefined, req.user, dto);
  }

  @Put(':id')
  @Roles('admin', 'manager')
  update(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: AuthenticatedUser },
    @Body() dto: SaveAdvancedRecordDto,
  ) {
    return this.operations.save(id, req.user, dto);
  }

  @Patch(':id/status')
  @Roles('admin', 'manager')
  updateStatus(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: AuthenticatedUser },
    @Body('status') status: string,
  ) {
    return this.operations.updateStatus(id, req.user, status);
  }

  @Get(':id/versions')
  @Roles('admin', 'manager')
  versions(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.operations.versions(id, req.user);
  }

  @Get(':id/runs')
  @Roles('admin', 'manager')
  automationRuns(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.operations.automationRuns(id, req.user);
  }

  @Get(':id/shift-tasks')
  @Roles('admin', 'manager')
  shiftTasks(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.operations.shiftTasks(id, req.user);
  }

  @Get(':id/acknowledgements')
  @Roles('admin', 'manager')
  acknowledgements(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.operations.acknowledgements(id, req.user);
  }

  @Post(':id/acknowledge')
  acknowledge(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.operations.acknowledge(id, req.user);
  }

  @Post(':id/responses')
  submitSurveyResponse(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: AuthenticatedUser },
    @Body() dto: SubmitSurveyResponseDto,
  ) {
    return this.operations.submitSurveyResponse(id, req.user, dto.answers);
  }

  @Get(':id/responses')
  @Roles('admin', 'manager')
  surveyResponses(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: { user: AuthenticatedUser },
  ) {
    return this.operations.surveyResponses(id, req.user);
  }
}
