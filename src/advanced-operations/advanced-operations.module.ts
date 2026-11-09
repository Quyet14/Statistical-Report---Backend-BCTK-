import { Module } from '@nestjs/common';
import { AdvancedOperationsController } from './advanced-operations.controller';
import { AdvancedOperationsService } from './advanced-operations.service';

@Module({
  controllers: [AdvancedOperationsController],
  providers: [AdvancedOperationsService],
})
export class AdvancedOperationsModule {}
