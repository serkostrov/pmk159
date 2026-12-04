import { Module } from '@nestjs/common';
import { ImportProfilesService } from './import-profiles.service.js';
import { ImportProfilesController, ImportsController } from './imports.controller.js';
import { ImportsService } from './imports.service.js';

@Module({
  controllers: [ImportsController, ImportProfilesController],
  providers: [ImportsService, ImportProfilesService],
})
export class ImportsModule {}
