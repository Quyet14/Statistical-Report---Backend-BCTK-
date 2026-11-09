import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ArrayMaxSize,
  ArrayUnique,
  IsArray,
  IsInt,
  Min,
} from 'class-validator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { TaskDependenciesService } from './task-dependencies.service';
import { dependenciesEnabled } from './task-dependencies';
export class DependenciesDto {
  @IsArray()
  @ArrayMaxSize(50)
  @ArrayUnique()
  @IsInt({ each: true })
  @Min(1, { each: true })
  dependencyIds: number[];
}
@Controller('work')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TaskDependenciesController {
  constructor(private readonly dependencies: TaskDependenciesService) {}
  @Get('dependencies/capabilities') capabilities() {
    return { enabled: dependenciesEnabled() };
  }
  @Get('tasks/:id/dependencies') get(
    @Param('id', ParseIntPipe) id: number,
    @Req() req: any,
  ) {
    return this.dependencies.get(id, req.user);
  }
  @Put('tasks/:id/dependencies')
  @Roles('admin', 'manager', 'leader')
  save(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: DependenciesDto,
    @Req() req: any,
  ) {
    return this.dependencies.save(id, dto.dependencyIds, req.user);
  }
}
