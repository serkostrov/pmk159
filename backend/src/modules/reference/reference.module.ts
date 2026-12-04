import { Module } from '@nestjs/common';
import { ActsModule } from '../acts/acts.module.js';
import { ImportReferenceController, ReferenceWorksController } from './reference.controller.js';
import { ReferenceWorksService } from './reference-works.service.js';

@Module({
  imports: [ActsModule],
  controllers: [ReferenceWorksController, ImportReferenceController],
  providers: [ReferenceWorksService],
})
export class ReferenceModule {}
