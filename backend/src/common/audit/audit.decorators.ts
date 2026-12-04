/**
 * Декораторы журнала действий.
 *
 * - `@Audit(action, opts?)` — пометить изменяющий обработчик: после успешного ответа
 *   AuditInterceptor пишет строку журнала. `opts.id` — имя параметра пути с id сущности
 *   (по умолчанию «id», false — без сущности). importId берётся из параметра пути `importId`.
 * - `@NoAudit()` — изменяющий обработчик, который в журнал сознательно не пишем
 *   (например предпросмотр). Тест покрытия требует `@Audit` ИЛИ `@NoAudit`.
 */
import { SetMetadata } from '@nestjs/common';
import type { AuditAction } from '../../contracts/index.js';

export const IS_AUDIT = 'audit:audit';
export const IS_NO_AUDIT = 'audit:noAudit';

export type AuditOptions = {
  /** Имя параметра пути с id сущности. По умолчанию «id»; false — у действия нет одной сущности. */
  id?: string | false;
};

export const Audit = (action: AuditAction, opts?: AuditOptions) =>
  SetMetadata(IS_AUDIT, { action, id: opts?.id ?? 'id' });

export const NoAudit = () => SetMetadata(IS_NO_AUDIT, true);
