import { Module } from '@nestjs/common';
import {
  ObjectsController,
  OrganizationsController,
  RepresentativesController,
} from './directory.controller.js';
import { ObjectsService } from './objects.service.js';
import { OrganizationsService } from './organizations.service.js';
import { RepresentativesService } from './representatives.service.js';

@Module({
  controllers: [OrganizationsController, ObjectsController, RepresentativesController],
  providers: [OrganizationsService, ObjectsService, RepresentativesService],
})
export class DirectoryModule {}
