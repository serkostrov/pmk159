import { Module } from '@nestjs/common';
import { SuggestController } from './suggest.controller.js';
import { SuggestService } from './suggest.service.js';

@Module({ controllers: [SuggestController], providers: [SuggestService] })
export class SuggestModule {}
