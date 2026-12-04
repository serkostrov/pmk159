import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../common/config/env.js';
import { contains, pageArgs, paged } from '../../common/list.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import { type AuditListQuery, type AuditLogDto, type Page } from '../../contracts/index.js';

/** Смещение пояса на дату: «+03:00» для Europe/Moscow. */
export function tzOffset(timeZone: string, day: string): string {
  const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' })
    .formatToParts(new Date(`${day}T12:00:00Z`))
    .find((p) => p.type === 'timeZoneName')?.value;
  // «GMT» без смещения — это UTC
  return name && name !== 'GMT' ? name.replace('GMT', '') : 'Z';
}

const toDto = (r: {
  id: string;
  createdAt: Date;
  userId: string | null;
  userName: string | null;
  action: string;
  entity: string | null;
  entityId: string | null;
  importId: string | null;
  objectId: string | null;
  summary: string;
  changes: unknown;
  ip: string | null;
  userAgent: string | null;
}): AuditLogDto => ({
  id: r.id,
  createdAt: r.createdAt.toISOString(),
  userId: r.userId,
  userName: r.userName,
  action: r.action as AuditLogDto['action'],
  entity: r.entity,
  entityId: r.entityId,
  importId: r.importId,
  objectId: r.objectId,
  summary: r.summary,
  changes: (r.changes as Record<string, unknown> | null) ?? null,
  ip: r.ip,
  userAgent: r.userAgent,
});

@Injectable()
export class AuditReadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  async page(query: AuditListQuery): Promise<Page<AuditLogDto>> {
    const where = {
      AND: [] as Record<string, unknown>[],
    };
    if (query.q) where.AND.push({ summary: contains(query.q) });
    if (query.userId) where.AND.push({ userId: query.userId });
    if (query.entity) where.AND.push({ entity: query.entity });
    if (query.action) where.AND.push({ action: query.action });
    if (query.importId) where.AND.push({ importId: query.importId });
    if (query.entityId) where.AND.push({ entityId: query.entityId });
    // Границы периода — в поясе заказчика (APP_TIMEZONE): сервер в контейнере живёт в UTC
    const tz = this.config.get('APP_TIMEZONE', { infer: true });
    if (query.from) {
      where.AND.push({
        createdAt: { gte: new Date(`${query.from}T00:00:00${tzOffset(tz, query.from)}`) },
      });
    }
    if (query.to) {
      where.AND.push({
        createdAt: { lte: new Date(`${query.to}T23:59:59.999${tzOffset(tz, query.to)}`) },
      });
    }

    const count = this.prisma.auditLog.count({ where });
    const rows = this.prisma.auditLog.findMany({
      where,
      orderBy: { createdAt: query.dir === 'asc' ? 'asc' : 'desc' },
      ...pageArgs(query),
    });
    return paged(query, count, rows, toDto);
  }
}
