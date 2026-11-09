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
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import type { AuthenticatedUser } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { HospitalOperationsService } from './hospital-operations.service';
import {
  CreateDepartmentRequestDto,
  CreateIncidentDto,
  CreateInspectionDto,
  EquipmentMaintenanceDto,
  EquipmentDto,
  IncidentStatusDto,
  RequestStatusDto,
} from './hospital-operations.dto';

type AuthenticatedRequest = { user: AuthenticatedUser };
type ListQuery = {
  page?: string;
  limit?: string;
  status?: string;
  search?: string;
};

@Controller('hospital-operations')
@UseGuards(JwtAuthGuard, RolesGuard)
export class HospitalOperationsController {
  constructor(private readonly operations: HospitalOperationsService) {}

  @Get('capabilities')
  capabilities() {
    return this.operations.capabilities();
  }

  @Get('departments')
  departments() {
    return this.operations.departments();
  }

  @Get('recipients')
  recipients(
    @Req() req: AuthenticatedRequest,
    @Query('departmentId') departmentId: string,
  ) {
    return this.operations.recipients(req.user, Number(departmentId));
  }

  @Get('requests')
  requests(@Req() req: AuthenticatedRequest, @Query() query: ListQuery) {
    return this.operations.requests(req.user, query);
  }

  @Post('requests')
  createRequest(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateDepartmentRequestDto,
  ) {
    return this.operations.createRequest(req.user, dto);
  }

  @Patch('requests/:id/status')
  updateRequest(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: RequestStatusDto,
  ) {
    return this.operations.updateRequest(req.user, id, dto);
  }

  @Get('incidents')
  incidents(@Req() req: AuthenticatedRequest, @Query() query: ListQuery) {
    return this.operations.incidents(req.user, query);
  }

  @Post('incidents/from-checklist')
  createIncident(
    @Req() req: AuthenticatedRequest,
    @Body() dto: CreateIncidentDto,
  ) {
    return this.operations.createIncident(req.user, dto);
  }

  @Patch('incidents/:id/status')
  updateIncident(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: IncidentStatusDto,
  ) {
    return this.operations.updateIncident(req.user, id, dto);
  }

  @Get('equipment')
  equipment(@Req() req: AuthenticatedRequest, @Query() query: ListQuery) {
    return this.operations.equipment(req.user, query);
  }

  @Post('equipment')
  createEquipment(@Req() req: AuthenticatedRequest, @Body() dto: EquipmentDto) {
    return this.operations.saveEquipment(req.user, undefined, dto);
  }

  @Put('equipment/:id')
  updateEquipment(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: EquipmentDto,
  ) {
    return this.operations.saveEquipment(req.user, id, dto);
  }

  @Get('equipment/qr/:code')
  equipmentByQr(@Req() req: AuthenticatedRequest, @Param('code') code: string) {
    return this.operations.equipmentByQr(req.user, code);
  }

  @Post('equipment/:id/inspections')
  inspectEquipment(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CreateInspectionDto,
  ) {
    return this.operations.inspectEquipment(req.user, id, dto);
  }

  @Post('equipment/:id/maintenance')
  maintainEquipment(
    @Req() req: AuthenticatedRequest,
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: EquipmentMaintenanceDto,
  ) {
    return this.operations.maintainEquipment(req.user, id, dto);
  }
}
