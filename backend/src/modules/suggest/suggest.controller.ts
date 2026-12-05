import { Controller, Get, Query } from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { z } from 'zod';
import {
  type AddressSuggestion,
  type PartySuggestion,
  type SuggestStatus,
  suggestQuerySchema,
} from '../../contracts/index.js';
import { SuggestService } from './suggest.service.js';

/** Подсказки DaData. Только чтение: журнал действий не нужен. */
@ApiTags('suggest')
@Controller('suggest')
export class SuggestController {
  constructor(private readonly suggest: SuggestService) {}

  @Get('status')
  status(): SuggestStatus {
    return { enabled: this.suggest.enabled };
  }

  @Get('party')
  party(
    @Query({ schema: suggestQuerySchema }) query: z.output<typeof suggestQuerySchema>,
  ): Promise<PartySuggestion[]> {
    return this.suggest.party(query.q);
  }

  @Get('party/by-id')
  partyById(
    @Query({ schema: suggestQuerySchema }) query: z.output<typeof suggestQuerySchema>,
  ): Promise<PartySuggestion[]> {
    return this.suggest.partyById(query.q);
  }

  @Get('address')
  address(
    @Query({ schema: suggestQuerySchema }) query: z.output<typeof suggestQuerySchema>,
  ): Promise<AddressSuggestion[]> {
    return this.suggest.address(query.q);
  }
}
