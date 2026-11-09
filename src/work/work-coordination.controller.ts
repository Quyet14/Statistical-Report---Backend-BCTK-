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
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsIn,
  IsInt,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { WorkCoordinationService } from './work-coordination.service';
import { coordinationEnabled } from './work-coordination-policy';
class ReasonDto {
  @IsString() @Length(3, 1000) reason: string;
}
class EstimateDto {
  @IsInt() @Min(0) @Max(43200) minutes: number;
}
class TransferDto extends ReasonDto {
  @IsInt() @Min(1) receiverId: number;
}
class HandoffDto extends TransferDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(200)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  taskIds: number[];
}
class DecisionDto extends ReasonDto {
  @IsIn(['accept', 'reject', 'cancel']) action: string;
}
@Controller('work/coordination')
@UseGuards(JwtAuthGuard, RolesGuard)
export class WorkCoordinationController {
  constructor(private readonly coordination: WorkCoordinationService) {}
  @Get('capabilities') capabilities() {
    return { enabled: coordinationEnabled() };
  }
  @Get('tasks/:id') details(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: any,
  ) {
    return this.coordination.details(id, req.user);
  }
  @Put('tasks/:id/estimate') @Roles('admin', 'manager', 'leader') estimate(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: EstimateDto,
    @Req() req: any,
  ) {
    return this.coordination.estimate(id, dto.minutes, req.user);
  }
  @Post('tasks/:id/start') start(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: any,
  ) {
    return this.coordination.start(id, req.user);
  }
  @Post('timer/stop') stop(@Req() req: any) {
    return this.coordination.stop(req.user);
  }
  @Post('tasks/:id/return') requestReturn(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReasonDto,
    @Req() req: any,
  ) {
    return this.coordination.requestReturn(id, dto.reason, req.user);
  }
  @Post('tasks/:id/resolve-return') resolveReturn(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ReasonDto,
    @Req() req: any,
  ) {
    return this.coordination.resolveReturn(id, dto.reason, req.user);
  }
  @Post('tasks/:id/transfer') @Roles('admin', 'manager', 'leader') transfer(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: TransferDto,
    @Req() req: any,
  ) {
    return this.coordination.transfer(id, dto.receiverId, dto.reason, req.user);
  }
  @Get('handoffs') handoffs(@Req() req: any, @Query('page') page?: number) {
    return this.coordination.handoffs(req.user, page);
  }
  @Get('handoffs/:id') handoff(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: any,
  ) {
    return this.coordination.handoffDetail(id, req.user);
  }
  @Post('handoffs') @Roles('admin', 'manager', 'leader') createHandoff(
    @Body() dto: HandoffDto,
    @Req() req: any,
  ) {
    return this.coordination.createHandoff(
      dto.taskIds,
      dto.receiverId,
      dto.reason,
      req.user,
    );
  }
  @Post('handoffs/:id/decision') decision(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DecisionDto,
    @Req() req: any,
  ) {
    return this.coordination.decideHandoff(
      id,
      dto.action,
      dto.reason,
      req.user,
    );
  }
}
