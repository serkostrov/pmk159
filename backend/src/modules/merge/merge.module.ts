import { Module } from '@nestjs/common';
import { ActsModule } from '../acts/acts.module.js';
import { MergeExcelController } from './merge-excel.controller.js';
import { MergeExcelService } from './merge-excel.service.js';

@Module({
  imports: [ActsModule],
  controllers: [MergeExcelController],
  providers: [MergeExcelService],
})
export class MergeModule {}
