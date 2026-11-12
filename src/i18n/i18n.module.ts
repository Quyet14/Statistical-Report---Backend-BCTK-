import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { I18nController } from './i18n.controller';
import { I18nService } from './i18n.service';
import { UiStringEntity } from './ui-string.entity';

@Module({
  imports: [TypeOrmModule.forFeature([UiStringEntity])],
  controllers: [I18nController],
  providers: [I18nService],
})
export class I18nModule {}
