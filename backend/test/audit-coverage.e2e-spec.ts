/**
 * Тест покрытия журнала действий.
 *
 * Через DiscoveryService и MetadataScanner обходит все контроллеры. Каждый обработчик
 * с методом POST, PUT, PATCH или DELETE обязан иметь `@Audit` или `@NoAudit`, иначе тест
 * падает со списком пропущенных. Если убрать декоратор с любого изменяющего обработчика —
 * тест ловит это.
 */
import { type INestApplication, RequestMethod } from '@nestjs/common';
import { METHOD_METADATA } from '@nestjs/common/constants.js';
import { DiscoveryModule, DiscoveryService, MetadataScanner, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { IS_AUDIT, IS_NO_AUDIT } from '../src/common/audit/audit.decorators.js';

/** Nest хранит метод маршрута числом из RequestMethod, а не строкой. */
const MUTATING = new Set<RequestMethod>([
  RequestMethod.POST,
  RequestMethod.PUT,
  RequestMethod.PATCH,
  RequestMethod.DELETE,
]);

describe('журнал: каждый изменяющий обработчик помечен', () => {
  it('все POST/PUT/PATCH/DELETE имеют @Audit или @NoAudit', async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule, DiscoveryModule],
    }).compile();
    const app: INestApplication = moduleRef.createNestApplication();
    await app.init();

    const discovery = app.get(DiscoveryService);
    const scanner = app.get(MetadataScanner);
    const reflector = app.get(Reflector);

    const missing: string[] = [];
    let checked = 0;
    for (const controller of discovery.getControllers()) {
      const prototype = controller.instance;
      if (!prototype) continue;
      const methods = scanner.getAllMethodNames(prototype);
      for (const method of methods) {
        const methodRef = prototype[method];
        if (typeof methodRef !== 'function') continue;
        const httpMethod = reflector.get<RequestMethod | undefined>(METHOD_METADATA, methodRef);
        if (httpMethod === undefined || !MUTATING.has(httpMethod)) continue;
        checked++;
        const isAudit = reflector.get<unknown>(IS_AUDIT, methodRef);
        const isNoAudit = reflector.get<unknown>(IS_NO_AUDIT, methodRef);
        if (!isAudit && !isNoAudit) {
          missing.push(`${controller.name}.${method} (${RequestMethod[httpMethod]})`);
        }
      }
    }

    await app.close();
    // Защита от «пустого» прохода: если метаданные не прочитались, проверять нечего
    expect(checked).toBeGreaterThan(40);
    expect(missing).toEqual([]);
  });
});
