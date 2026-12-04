import { Module } from '@nestjs/common';
import {
  ActController,
  ActsController,
  PlaceRulesController,
  SpRulesController,
  WorkLinksController,
} from './acts.controller.js';
import { ActsService } from './acts.service.js';
import { RulesService } from './rules.service.js';

@Module({
  controllers: [
    ActsController,
    ActController,
    WorkLinksController,
    PlaceRulesController,
    SpRulesController,
  ],
  providers: [ActsService, RulesService],
  exports: [ActsService],
})
export class ActsModule {}
