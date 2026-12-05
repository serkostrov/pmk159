import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../common/config/env.js';
import type { AddressSuggestion, PartySuggestion } from '../../contracts/index.js';

const API = 'https://suggestions.dadata.ru/suggestions/api/4_1/rs';
/** После сбоя не дёргаем DaData минуту: иначе каждое нажатие клавиши ждёт таймаут */
const PAUSE_AFTER_FAILURE_MS = 60_000;
const CACHE_TTL_MS = 60 * 60_000;
const CACHE_LIMIT = 500;

type DadataParty = {
  value: string;
  data?: {
    inn?: string | null;
    ogrn?: string | null;
    kpp?: string | null;
    name?: { short_with_opf?: string | null; full_with_opf?: string | null } | null;
    address?: { value?: string | null; unrestricted_value?: string | null } | null;
    state?: { status?: string | null } | null;
  };
};
type DadataAddress = { value: string; unrestricted_value?: string | null };
type DadataResponse<T> = { suggestions?: T[] };

/**
 * Подсказки DaData. Необязательный сервис: без токена, при таймауте, ошибке сети или
 * отказе DaData методы возвращают пустой список и пишут предупреждение в лог. Исключений
 * наружу не бросают — формы и импорт работают и без подсказок.
 */
@Injectable()
export class SuggestService {
  private readonly logger = new Logger(SuggestService.name);
  private readonly token: string;
  private readonly timeoutMs: number;
  private pausedUntil = 0;
  private readonly cache = new Map<string, { at: number; value: unknown }>();

  constructor(config: ConfigService<Env, true>) {
    this.token = String(config.get('DADATA_TOKEN') ?? '').trim();
    this.timeoutMs = Number(config.get('DADATA_TIMEOUT_MS')) || 3000;
  }

  get enabled(): boolean {
    return this.token.length > 0;
  }

  /** Организации по названию, ИНН или ОГРН — для выпадающего списка при вводе. */
  async party(query: string): Promise<PartySuggestion[]> {
    const found = await this.call<DadataParty>('suggest/party', { query, count: 7 });
    return found.map(toParty);
  }

  /** Точный поиск по ИНН или ОГРН: головная организация первой. */
  async partyById(query: string): Promise<PartySuggestion[]> {
    const found = await this.call<DadataParty>('findById/party', {
      query: query.replace(/\D/g, ''),
      branch_type: 'MAIN',
      count: 5,
    });
    return found.map(toParty);
  }

  async address(query: string): Promise<AddressSuggestion[]> {
    const found = await this.call<DadataAddress>('suggest/address', { query, count: 7 });
    return found.map((item) => ({ value: item.unrestricted_value || item.value }));
  }

  private async call<T>(method: string, body: Record<string, unknown>): Promise<T[]> {
    if (!this.enabled || Date.now() < this.pausedUntil) return [];
    const key = `${method}:${JSON.stringify(body)}`;
    const cached = this.cache.get(key);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.value as T[];

    try {
      const response = await fetch(`${API}/${method}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
          Authorization: `Token ${this.token}`,
        },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(this.timeoutMs),
      });
      if (!response.ok) {
        // 401/403 — неверный токен, 429 — исчерпан дневной лимит: ждём и не шумим
        this.fail(`DaData ответила ${response.status} на ${method}`);
        return [];
      }
      const json = (await response.json()) as DadataResponse<T>;
      const value = Array.isArray(json.suggestions) ? json.suggestions : [];
      this.remember(key, value);
      return value;
    } catch (error) {
      this.fail(
        `DaData недоступна (${method}): ${error instanceof Error ? error.message : String(error)}`,
      );
      return [];
    }
  }

  private fail(message: string) {
    this.pausedUntil = Date.now() + PAUSE_AFTER_FAILURE_MS;
    this.logger.warn(`${message}. Подсказки выключены на минуту`);
  }

  private remember(key: string, value: unknown) {
    if (this.cache.size >= CACHE_LIMIT) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(key, { at: Date.now(), value });
  }
}

function toParty(item: DadataParty): PartySuggestion {
  const data = item.data ?? {};
  const status = data.state?.status ?? null;
  return {
    name: data.name?.short_with_opf || item.value,
    fullName: data.name?.full_with_opf || null,
    inn: data.inn || null,
    ogrn: data.ogrn || null,
    kpp: data.kpp || null,
    address: data.address?.unrestricted_value || data.address?.value || null,
    inactive: status === 'LIQUIDATED' || status === 'LIQUIDATING' || status === 'BANKRUPT',
  };
}
