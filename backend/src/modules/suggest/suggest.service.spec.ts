import type { ConfigService } from '@nestjs/config';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Env } from '../../common/config/env.js';
import { SuggestService } from './suggest.service.js';

const make = (token = 'test-token') =>
  new SuggestService({
    get: (key: string) => ({ DADATA_TOKEN: token, DADATA_TIMEOUT_MS: 500 })[key],
  } as unknown as ConfigService<Env, true>);

const party = {
  value: 'ООО "СТРОЙСЕРВИС"',
  data: {
    inn: '1603002962',
    ogrn: '1021605355881',
    kpp: '165501001',
    name: {
      short_with_opf: 'ООО "СТРОЙСЕРВИС"',
      full_with_opf: 'ОБЩЕСТВО С ОГРАНИЧЕННОЙ ОТВЕТСТВЕННОСТЬЮ "СТРОЙСЕРВИС"',
    },
    address: { value: 'г Казань', unrestricted_value: '420012, Респ Татарстан, г Казань' },
    state: { status: 'ACTIVE' },
  },
};

const ok = (suggestions: unknown[]) =>
  new Response(JSON.stringify({ suggestions }), { status: 200 });

afterEach(() => vi.restoreAllMocks());

describe('SuggestService', () => {
  it('без токена выключен и в сеть не ходит', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    const service = make('');
    expect(service.enabled).toBe(false);
    expect(await service.party('стройсервис')).toEqual([]);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('разбирает организацию: краткое имя, реквизиты, адрес с индексом', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok([party]));
    const [found] = await make().partyById('1603 002 962');
    expect(found).toEqual({
      name: 'ООО "СТРОЙСЕРВИС"',
      fullName: 'ОБЩЕСТВО С ОГРАНИЧЕННОЙ ОТВЕТСТВЕННОСТЬЮ "СТРОЙСЕРВИС"',
      inn: '1603002962',
      ogrn: '1021605355881',
      kpp: '165501001',
      address: '420012, Респ Татарстан, г Казань',
      inactive: false,
    });
  });

  it('ошибка сети или таймаут — пустой ответ, без исключения, и пауза на минуту', async () => {
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockRejectedValue(new DOMException('timeout', 'TimeoutError'));
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const service = make();
    expect(await service.party('строй')).toEqual([]);
    // Во время паузы в сеть больше не ходим
    expect(await service.address('казань')).toEqual([]);
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });

  it('отказ DaData (403, 429) — пустой ответ', async () => {
    vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{}', { status: 429 }));
    expect(await make().party('строй')).toEqual([]);
  });

  it('повторный запрос берётся из кэша', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(ok([party]));
    const service = make();
    await service.party('стройсервис');
    await service.party('стройсервис');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
  });
});
