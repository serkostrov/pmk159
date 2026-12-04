/**
 * Глобальный интерцептор журнала действий.
 *
 * Работает только для обработчиков с `@Audit(...)`: запускает обработчик в AsyncLocalStorage
 * (сервисы добавляют подробности через `audit()`), а после успешного ответа пишет строку
 * журнала. Запасной summary — подпись из каталога AUDIT_ACTIONS, затем очищенное тело
 * запроса. Ошибка записи в журнал не роняет ответ — уходит в лог Nest.
 */
import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { AUDIT_ACTIONS } from '../../contracts/index.js';
import type { AuthedRequest } from '../auth/decorators.js';
import { type AuditContextValue, requestAudit } from './audit.context.js';
import { type AuditOptions, IS_AUDIT } from './audit.decorators.js';
import { AuditService, sanitizeForAudit } from './audit.service.js';

type AuditMetadata = AuditOptions & { action: string };

@Injectable()
export class AuditInterceptor implements NestInterceptor {
  constructor(
    private readonly reflector: Reflector,
    private readonly audit: AuditService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const meta = this.reflector.get<AuditMetadata>(IS_AUDIT, context.getHandler());
    if (!meta) return next.handle();

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const store: AuditContextValue = {};
    let response: unknown;

    return new Observable((subscriber) => {
      requestAudit.run(store, () => {
        next.handle().subscribe({
          next: (value) => {
            response = value;
            subscriber.next(value);
          },
          error: (err) => subscriber.error(err),
          // Ответ успешен — пишем журнал и только потом отдаём ответ: следующий запрос
          // клиента (например, открыть журнал) уже видит запись
          complete: () => {
            void this.write(req, meta, store, response).finally(() => subscriber.complete());
          },
        });
      });
    });
  }

  private async write(
    req: AuthedRequest,
    meta: AuditMetadata,
    store: AuditContextValue,
    response: unknown,
  ) {
    const catalog = AUDIT_ACTIONS[meta.action as keyof typeof AUDIT_ACTIONS];
    const entity = catalog?.entity ?? meta.action.split('.')[0];

    // id сущности: от сервиса → из пути → из ответа (создание)
    const fromPath = meta.id ? (req.params[meta.id] as string | undefined) : undefined;
    const fromResponse =
      meta.id && response && typeof response === 'object' && 'id' in response
        ? String((response as { id: unknown }).id)
        : undefined;
    const entityId = store.entityId ?? fromPath ?? fromResponse ?? null;
    const importId = store.importId ?? (req.params.importId as string | undefined) ?? null;
    const objectId = store.objectId ?? null;

    // Запасной вариант без подробностей от сервиса: подпись из каталога и очищенное тело
    const summary = store.summary ?? catalog?.label ?? `Действие «${meta.action}»`;
    const changes = store.changes ?? fallbackChanges(req);

    try {
      await this.audit.write({
        userId: req.user?.id ?? null,
        userName: req.user?.fullName ?? null,
        action: meta.action,
        entity,
        entityId,
        summary,
        changes: changes ?? null,
        importId,
        objectId,
        ip: req.ip ?? null,
        userAgent: (req.headers['user-agent'] as string | undefined) ?? null,
      });
    } catch (err) {
      console.error('[audit] не удалось записать действие', meta.action, err);
    }
  }
}

/** Тело запроса без секретов — если сервис не положил подробностей. Файл — имя и размер. */
function fallbackChanges(
  req: AuthedRequest & { file?: Express.Multer.File },
): Record<string, unknown> | undefined {
  const out: Record<string, unknown> = {};
  const body: unknown = req.body;
  if (body && typeof body === 'object') {
    const clean = sanitizeForAudit(body) as Record<string, unknown>;
    if (Object.keys(clean).length) out.body = clean;
  }
  if (req.file) out.file = { name: req.file.originalname, size: req.file.size };
  return Object.keys(out).length ? out : undefined;
}
