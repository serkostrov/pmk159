import { Module } from '@nestjs/common';
import { ExportController, TemplatesController } from './export.controller.js';
import { ExportService } from './export.service.js';
import { TemplatesService } from './templates.service.js';

@Module({
  controllers: [ExportController, TemplatesController],
  providers: [ExportService, TemplatesService],
})
export class ExportModule {}
