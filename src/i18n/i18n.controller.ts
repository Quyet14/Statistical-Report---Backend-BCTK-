import {
  BadRequestException,
  Controller,
  Get,
  Param,
  Query,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../common/guards/jwt-auth.guard';
import { I18nService } from './i18n.service';

@Controller('i18n')
@UseGuards(JwtAuthGuard)
export class I18nController {
  constructor(private readonly i18n: I18nService) {}

  @Get(':locale')
  async dictionary(
    @Param('locale') locale: string,
    @Query('offset') offset?: string,
    @Query('limit') limit?: string,
  ) {
    if (locale !== 'vi' && locale !== 'en') {
      throw new BadRequestException('Ngôn ngữ không hợp lệ');
    }
    const paged = offset !== undefined || limit !== undefined;
    const parsedOffset = offset === undefined ? 0 : Number(offset);
    const parsedLimit = paged
      ? limit === undefined
        ? 40
        : Number(limit)
      : this.i18n.catalogSize;
    if (
      !Number.isSafeInteger(parsedOffset) ||
      parsedOffset < 0 ||
      !Number.isSafeInteger(parsedLimit) ||
      parsedLimit < 1 ||
      (paged && parsedLimit > 80)
    )
      throw new BadRequestException('Phân trang bản dịch không hợp lệ');
    const translations = await this.i18n.dictionary(
      locale,
      parsedOffset,
      parsedLimit,
    );
    return paged
      ? {
          translations,
          offset: parsedOffset,
          total: this.i18n.catalogSize,
        }
      : translations;
  }
}
