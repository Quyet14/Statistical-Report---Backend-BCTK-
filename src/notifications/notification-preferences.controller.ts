import {
  Body,
  Controller,
  Get,
  Put,
  Req,
  UseGuards,
  ServiceUnavailableException,
} from '@nestjs/common';
import { IsBoolean } from 'class-validator';
import { DataSource } from 'typeorm';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { collaborationEnabled } from '../work/work-collaboration-policy';
class PreferencesDto {
  @IsBoolean() upcoming: boolean;
  @IsBoolean() overdue: boolean;
  @IsBoolean() mentions: boolean;
  @IsBoolean() handoffs: boolean;
  @IsBoolean() approvals: boolean;
}
@Controller('notifications/preferences')
@UseGuards(JwtAuthGuard)
export class NotificationPreferencesController {
  constructor(private readonly db: DataSource) {}
  @Get('capabilities') capabilities() {
    return { enabled: collaborationEnabled() };
  }
  @Get() async get(@Req() req: any) {
    if (!collaborationEnabled())
      throw new ServiceUnavailableException('Cấu hình thông báo chưa được bật');
    const [row] = await this.db.query(
      'SELECT upcoming,overdue,mentions,handoffs,approvals FROM notification_preferences WHERE userId=?',
      [req.user.id],
    );
    return Object.fromEntries(
      ['upcoming', 'overdue', 'mentions', 'handoffs', 'approvals'].map(
        (key) => [key, row ? !!row[key] : true],
      ),
    );
  }
  @Put() async save(@Req() req: any, @Body() dto: PreferencesDto) {
    if (!collaborationEnabled())
      throw new ServiceUnavailableException('Cấu hình thông báo chưa được bật');
    await this.db.query(
      'INSERT INTO notification_preferences(userId,upcoming,overdue,mentions,handoffs,approvals) VALUES(?,?,?,?,?,?) ON DUPLICATE KEY UPDATE upcoming=VALUES(upcoming),overdue=VALUES(overdue),mentions=VALUES(mentions),handoffs=VALUES(handoffs),approvals=VALUES(approvals)',
      [
        req.user.id,
        dto.upcoming,
        dto.overdue,
        dto.mentions,
        dto.handoffs,
        dto.approvals,
      ],
    );
    return this.get(req);
  }
}
