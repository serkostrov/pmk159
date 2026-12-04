/** Запись строки журнала. */
import { Global, Injectable, Module } from '@nestjs/common';
import type { Prisma } from '../../generated/prisma/client.js';
import { PrismaService } from '../prisma/prisma.service.js';

export type AuditWrite = {
  userId: string | null;
  userName: string | null;
  action: string;
  entity: string;
  entityId: string | null;
  summary: string;
  changes?: Record<string, unknown> | null;
  importId?: string | null;
  objectId?: string | null;
  ip?: string | null;
  userAgent?: string | null;
};

/** Поля из тела запроса, никогда не попадающие в журнал. */
export const SECRET_FIELDS = ['password', 'current', 'next', 'token'];

/** Вырезает секреты и большие файлы из объекта для запасной записи в журнал. */
export function sanitizeForAudit(value: unknown): unknown {
  if (Array.isArray(value)) return value.slice(0, 20).map(sanitizeForAudit);
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value)) {
      if (SECRET_FIELDS.includes(key) || key.toLowerCase().includes('password')) continue;
      out[key] =
        typeof val === 'string' && val.length > 2000
          ? `${val.slice(0, 2000)}…`
          : sanitizeForAudit(val);
    }
    return out;
  }
  return value;
}

@Injectable()
export class AuditService {
  constructor(private readonly prisma: PrismaService) {}

  /** Пишет строку журнала. Ошибка не роняет вызывающий код (перехватывается интерцептором). */
  async write(input: AuditWrite) {
    await this.prisma.auditLog.create({
      data: {
        userId: input.userId,
        userName: input.userName,
        action: input.action,
        entity: input.entity,
        entityId: input.entityId,
        summary: input.summary,
        changes: (input.changes ?? null) as Prisma.InputJsonValue | undefined,
        importId: input.importId ?? null,
        objectId: input.objectId ?? null,
        ip: input.ip?.slice(0, 100) ?? null,
        userAgent: input.userAgent?.slice(0, 500) ?? null,
      },
    });
  }
}

@Global()
@Module({ providers: [AuditService], exports: [AuditService] })
export class AuditModule {}
