import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import { IsInt, IsString, Length, Min } from 'class-validator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { ReviewDelegationService } from './review-delegation.service';
import { reviewDelegationEnabled } from './review-delegation-policy';
class DelegationDto {
  @IsInt() @Min(1) delegateId: number;
  @IsString() @Length(10, 10) fromDate: string;
  @IsString() @Length(10, 10) toDate: string;
  @IsString() @Length(3, 1000) reason: string;
}
@Controller('work/review-delegations')
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin', 'manager', 'leader')
export class ReviewDelegationController {
  constructor(private readonly service: ReviewDelegationService) {}
  @Get('capabilities') capabilities() {
    return { enabled: reviewDelegationEnabled() };
  }
  @Get() list(@Req() req: any) {
    return this.service.list(req.user);
  }
  @Post() create(@Req() req: any, @Body() dto: DelegationDto) {
    return this.service.create(dto, req.user);
  }
  @Post(':id/revoke') revoke(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: any,
  ) {
    return this.service.revoke(id, req.user);
  }
}
