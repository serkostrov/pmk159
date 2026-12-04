import { Module } from '@nestjs/common';
import { ImportQualityController, QualityDocumentsController } from './quality.controller.js';
import { QualityDocumentsService } from './quality-documents.service.js';

@Module({
  controllers: [QualityDocumentsController, ImportQualityController],
  providers: [QualityDocumentsService],
})
export class QualityModule {}
