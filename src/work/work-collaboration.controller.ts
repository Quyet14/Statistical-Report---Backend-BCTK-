import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Query,
  Req,
  UseGuards,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsIn,
  IsInt,
  IsNumber,
  IsOptional,
  IsString,
  Length,
  Max,
  Min,
} from 'class-validator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { WorkCollaborationService } from './work-collaboration.service';
import { WorkService } from './work.service';
import { collaborationEnabled } from './work-collaboration-policy';
class ParticipantsDto {
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  userIds: number[];
}
class ApprovalsDto {
  @IsArray()
  @ArrayMaxSize(5)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  reviewerIds: number[];
}
class FieldDto {
  @IsIn(['tick', 'number', 'signature']) type: string;
  @IsOptional() @IsNumber() @Min(-1000000000) @Max(1000000000) min?: number;
  @IsOptional() @IsNumber() @Min(-1000000000) @Max(1000000000) max?: number;
}
class ValueDto {
  @IsOptional() @IsNumber() @Min(-1000000000) @Max(1000000000) value?: number;
  @IsOptional() @IsBoolean() sign?: boolean;
  @IsBoolean() completed: boolean;
}
class CommentDto {
  @IsString() @Length(1, 2000) body: string;
  @IsArray()
  @ArrayMaxSize(20)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  mentions: number[];
}
@Controller('work/collaboration')
@UseGuards(JwtAuthGuard, RolesGuard)
export class WorkCollaborationController {
  constructor(
    private readonly service: WorkCollaborationService,
    private readonly work: WorkService,
  ) {}
  @Get('capabilities') capabilities() {
    return { enabled: collaborationEnabled() };
  }
  @Get('tasks/:id') details(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: any,
  ) {
    return this.service.details(id, req.user);
  }
  @Put('tasks/:id/participants')
  @Roles('admin', 'manager', 'leader')
  participants(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ParticipantsDto,
    @Req() req: any,
  ) {
    return this.service.participants(id, dto.userIds, req.user);
  }
  @Put('tasks/:id/approvals') @Roles('admin', 'manager', 'leader') approvals(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: ApprovalsDto,
    @Req() req: any,
  ) {
    return this.service.approvals(id, dto.reviewerIds, req.user);
  }
  @Put('tasks/:id/fields/:itemId') @Roles('admin', 'manager', 'leader') field(
    @Param('id', ParseIntPipe) id: number,
    @Param('itemId', ParseIntPipe) itemId: number,
    @Body() dto: FieldDto,
    @Req() req: any,
  ) {
    return this.service.field(id, itemId, dto, req.user);
  }
  @Post('tasks/:id/fields/:itemId/value') value(
    @Param('id', ParseIntPipe) id: number,
    @Param('itemId', ParseIntPipe) itemId: number,
    @Body() dto: ValueDto,
    @Req() req: any,
  ) {
    if (!collaborationEnabled())
      throw new ServiceUnavailableException('Cộng tác chưa được bật');
    return this.work.checklist(id, itemId, dto, req.user);
  }
  @Get('tasks/:id/comments') comments(
    @Param('id', ParseIntPipe) id: number,
    @Query('page') page: number,
    @Req() req: any,
  ) {
    return this.service.comments(id, req.user, page);
  }
  @Post('tasks/:id/comments') comment(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: CommentDto,
    @Req() req: any,
  ) {
    return this.service.comment(id, dto.body, dto.mentions, req.user);
  }
  @Delete('tasks/:id/comments/:commentId') remove(
    @Param('id', ParseIntPipe) id: number,
    @Param('commentId', ParseIntPipe) commentId: number,
    @Req() req: any,
  ) {
    return this.service.removeComment(id, commentId, req.user);
  }
}
