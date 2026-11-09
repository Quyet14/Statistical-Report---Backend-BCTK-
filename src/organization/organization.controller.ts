import {
  Body,
  Controller,
  Get,
  Param,
  ParseIntPipe,
  Post,
  Put,
  Req,
  UseGuards,
} from '@nestjs/common';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsInt,
  IsOptional,
  IsString,
  Length,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { Type } from 'class-transformer';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { Roles } from '../common/decorators/roles.decorator';
import { OrganizationService } from './organization.service';
class MemberDto {
  @IsInt() @Min(1) userId: number;
  @IsOptional() @IsString() @MaxLength(100) position?: string;
}
class TeamDto {
  @IsString() @Length(1, 150) name: string;
  @IsInt() @Min(1) departmentId: number;
  @IsInt() @Min(1) leaderId: number;
  @IsOptional() @IsBoolean() active?: boolean;
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => MemberDto)
  members: MemberDto[];
}
@Controller('organization')
@UseGuards(JwtAuthGuard, RolesGuard)
export class OrganizationController {
  constructor(private readonly organization: OrganizationService) {}
  @Get() @Roles('admin', 'manager', 'leader', 'viewer') tree(@Req() req: any) {
    return this.organization.tree(req.user);
  }
  @Post('teams') @Roles('admin', 'manager') create(
    @Body() dto: TeamDto,
    @Req() req: any,
  ) {
    return this.organization.save(undefined, dto, req.user);
  }
  @Put('teams/:id') @Roles('admin', 'manager') update(
    @Param('id', ParseIntPipe) id: number,
    @Body() dto: TeamDto,
    @Req() req: any,
  ) {
    return this.organization.save(id, dto, req.user);
  }
}
