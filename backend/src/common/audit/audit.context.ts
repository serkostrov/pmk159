/**
 * Контекст журнала действий для текущего запроса.
 *
 * Детальные summary/changes сервисы кладут сюда через `audit()`, а глобальный
 * AuditInterceptor после успешного ответа пишет строку журнала. Контекст живёт
 * в AsyncLocalStorage — сервисам не нужно тянуть `req` через весь код.
 */
import { AsyncLocalStorage } from 'node:async_hooks';
import type { SessionUser } from '../../contracts/index.js';

/** Значения, которые может добавить сервис в текущий запрос. */
export type AuditContextValue = {
  summary?: string;
  changes?: Record<string, unknown>;
  entityId?: string;
  importId?: string;
  objectId?: string;
};

export const requestAudit = new AsyncLocalStorage<AuditContextValue>();

/** Контекст текущего запроса (внутри обработчика с @Audit). Вне запроса — undefined. */
export const audit = () => requestAudit.getStore();

/** Текущий пользователь для журнала (берется из контекста, не из req). */
export type AuditSession = SessionUser;
