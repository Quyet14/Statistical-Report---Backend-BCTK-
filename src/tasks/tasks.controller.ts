import { collaborationEnabled } from '../work/work-collaboration-policy';
import {
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  ParseIntPipe,
  Patch,
  Post,
  Query,
  Req,
  StreamableFile,
  UseGuards,
  UseInterceptors,
  UploadedFile,
  BadRequestException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Roles } from '../common/decorators/roles.decorator';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { RolesGuard } from '../common/guards/roles.guard';
import { TasksService } from './tasks.service';
import { CreateTaskDto } from './dto/create-task.dto';
import { UpdateTaskDto } from './dto/update-task.dto';
import { CreateChecklistItemDto } from './dto/create-checklist-item.dto';
import { UpdateChecklistItemDto } from './dto/update-checklist-item.dto';
import { TaskEvidenceService } from './task-evidence.service';

@Controller('tasks')
@UseGuards(JwtAuthGuard, RolesGuard)
export class TasksController {
  constructor(
    private readonly tasksService: TasksService,
    private readonly evidence: TaskEvidenceService,
  ) {}

  @Get('evidence/capabilities')
  evidenceCapabilities() {
    return this.evidence.capabilities();
  }

  @Get(':id/attachments')
  listAttachments(@Param('id', ParseIntPipe) id: number, @Req() req: any) {
    return this.evidence.list(id, req.user);
  }

  @Post(':id/attachments')
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: 5 * 1024 * 1024 } }),
  )
  addAttachment(
    @Param('id', ParseIntPipe) id: number,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: any,
  ) {
    if (!file) throw new BadRequestException('Thiếu file minh chứng');
    return this.evidence.add(id, file, req.user);
  }

  @Get(':id/attachments/:attachmentId/file')
  async downloadAttachment(
    @Param('id', ParseIntPipe) id: number,
    @Param('attachmentId', ParseIntPipe) attachmentId: number,
    @Req() req: any,
  ) {
    const file = await this.evidence.download(id, attachmentId, req.user);
    return new StreamableFile(file.stream, {
      type: file.mimeType,
      disposition: `attachment; filename*=UTF-8''${encodeURIComponent(file.filename)}`,
    });
  }

  @Delete(':id/attachments/:attachmentId')
  deleteAttachment(
    @Param('id', ParseIntPipe) id: number,
    @Param('attachmentId', ParseIntPipe) attachmentId: number,
    @Req() req: any,
  ) {
    return this.evidence.remove(id, attachmentId, req.user);
  }

  @Get()
  findAll(@Req() req: any, @Query('assigneeId') assigneeId?: string) {
    const filter = ['admin', 'manager', 'leader', 'viewer'].includes(
      req.user.role,
    )
      ? assigneeId
        ? +assigneeId
        : undefined
      : collaborationEnabled()
        ? undefined
        : req.user.id;
    return this.tasksService.findAll(req.user, filter);
  }

  @Get('mine')
  getMyTasks(@Req() req: any) {
    return this.tasksService.getMine(req.user);
  }

  @Get(':id')
  async findOne(@Param('id') id: string, @Req() req: any) {
    const task = await this.tasksService.findOne(+id, req.user);
    if (
      req.user.role === 'staff' &&
      task.assigneeId !== req.user.id &&
      !task.isParticipant
    ) {
      throw new ForbiddenException('Bạn không có quyền xem task này');
    }
    return task;
  }

  @Post()
  @Roles('admin', 'manager', 'leader')
  create(@Body() dto: CreateTaskDto, @Req() req: any) {
    return this.tasksService.create(dto, req.user);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateTaskDto,
    @Req() req: any,
  ) {
    return this.tasksService.update(+id, dto, req.user);
  }

  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: any) {
    return this.tasksService.remove(+id, req.user);
  }

  @Post(':id/checklist')
  addChecklist(
    @Param('id') id: string,
    @Body() dto: CreateChecklistItemDto,
    @Req() req: any,
  ) {
    return this.tasksService.addChecklistItem(+id, req.user, dto);
  }

  @Patch(':id/checklist/:itemId')
  updateChecklist(
    @Param('id') id: string,
    @Param('itemId') itemId: string,
    @Body() dto: UpdateChecklistItemDto,
    @Req() req: any,
  ) {
    return this.tasksService.updateChecklistItem(+id, +itemId, req.user, dto);
  }
}
