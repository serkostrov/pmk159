import { Module } from '@nestjs/common';
import { ActsModule } from '../acts/acts.module.js';
import { JournalController } from './journal.controller.js';
import { JournalService } from './journal.service.js';

@Module({
  imports: [ActsModule],
  controllers: [JournalController],
  providers: [JournalService],
})
export class JournalModule {}
