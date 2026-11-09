import {
  Controller,
  Get,
  Post,
  Param,
  Req,
  UseGuards,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import {
  JwtAuthGuard,
  AuthenticatedUser,
} from '../common/guards/jwt-auth.guard';
import { RefreshSessions } from '../common/refresh-sessions';
import { TrustedDevices } from '../common/trusted-devices';
@Controller('auth/sessions')
@UseGuards(JwtAuthGuard)
export class AccountSessionsController {
  constructor(
    private readonly sessions: RefreshSessions,
    private readonly devices: TrustedDevices,
  ) {}
  private ready() {
    if (process.env.SESSION_MANAGEMENT_ENABLED !== 'true')
      throw new ServiceUnavailableException('Quản lý phiên chưa được bật');
  }
  @Get('capabilities') capabilities() {
    return { enabled: process.env.SESSION_MANAGEMENT_ENABLED === 'true' };
  }
  @Get() async list(@Req() req: { user: AuthenticatedUser }) {
    this.ready();
    return {
      items: await this.sessions.listForUser(req.user.id, req.user.sessionId),
    };
  }
  @Post(':id/revoke') async revoke(
    @Param('id') id: string,
    @Req() req: { user: AuthenticatedUser },
  ) {
    this.ready();
    const record = await this.sessions.get(id);
    if (!record || record.userId !== req.user.id)
      throw new NotFoundException('Không tìm thấy phiên của bạn');
    if (record.deviceId) await this.devices.revoke(record.deviceId);
    await this.sessions.revoke(id);
    return { revoked: true, current: id === req.user.sessionId };
  }
}
