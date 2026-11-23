import type { Request, Response } from 'express';
import { Controller, Get, Header, Query, Req, Res, UseGuards } from '@nestjs/common';
import { IsIn, IsOptional, Matches } from 'class-validator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { HospitalReportsService } from './hospital-reports.service';
export class HospitalReportQuery {
  @IsOptional() @Matches(/^[a-f0-9]{64}$/) since?: string;
  @IsOptional() @IsIn(['day', 'month', 'year']) period?: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) date?: string;
}
@Controller('reports/hospital')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
export class HospitalReportsController {
  constructor(private readonly service: HospitalReportsService) {}
  @Get() @Header('Cache-Control', 'no-store')
  async overview(@Query() query: HospitalReportQuery, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    if (!query.since) return this.service.overview(query.period, query.date);
    const abort = new AbortController();
    const disconnect = () => abort.abort();
    request.on('aborted', disconnect); response.on('close', disconnect);
    try { return await this.service.changes(query.period, query.date, query.since, abort.signal); }
    finally { request.off('aborted', disconnect); response.off('close', disconnect); }
  }
}
