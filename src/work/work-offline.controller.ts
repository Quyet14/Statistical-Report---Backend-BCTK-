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
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  ArrayUnique,
  IsArray,
  IsBoolean,
  IsInt,
  IsString,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { WorkOfflineService, offlineEnabled } from './work-offline.service';
class SnapshotDto {
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  taskIds: number[];
}
class ChangeDto {
  @IsInt() @Min(1) id: number;
  @IsBoolean() completed: boolean;
}
class SyncDto {
  @IsString() @MaxLength(4000) snapshotProof: string;
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(100)
  @ValidateNested({ each: true })
  @Type(() => ChangeDto)
  changes: ChangeDto[];
}
@Controller('work/offline')
@UseGuards(JwtAuthGuard, RolesGuard)
export class WorkOfflineController {
  constructor(private readonly service: WorkOfflineService) {}
  @Get('capabilities') capabilities() {
    return { enabled: offlineEnabled(), maxTasks: 50, retentionHours: 24 };
  }
  @Post('snapshot') prepare(@Body() dto: SnapshotDto, @Req() req: any) {
    return this.service.prepare(dto.taskIds, req.user);
  }
  @Post('tasks/:id/sync') sync(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: SyncDto,
    @Req() req: any,
  ) {
    return this.service.sync(id, dto.snapshotProof, dto.changes, req.user);
  }
}
