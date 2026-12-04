import { ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { audit } from '../../common/audit/audit.context.js';
import { hashPassword } from '../../common/auth/password.js';
import { SessionService } from '../../common/auth/session.service.js';
import { contains, nullsLast, orderBy, pageArgs, paged, words } from '../../common/list.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import type {
  Page,
  SessionUser,
  SortDir,
  UserCreate,
  UserDto,
  UserListQuery,
  UserUpdate,
} from '../../contracts/index.js';

/** Отбор строки списка — без секретов. */
const SELECT = {
  id: true,
  email: true,
  fullName: true,
  role: true,
  isActive: true,
  deletedAt: true,
  lastLoginAt: true,
  createdAt: true,
} as const;

const toDto = (u: {
  id: string;
  email: string;
  fullName: string;
  role: string;
  isActive: boolean;
  deletedAt: Date | null;
  lastLoginAt: Date | null;
  createdAt: Date;
}): UserDto => ({
  id: u.id,
  email: u.email,
  fullName: u.fullName,
  role: u.role as UserDto['role'],
  isActive: u.isActive,
  deletedAt: u.deletedAt?.toISOString() ?? null,
  lastLoginAt: u.lastLoginAt?.toISOString() ?? null,
  createdAt: u.createdAt.toISOString(),
});

@Injectable()
export class UsersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
  ) {}

  /** Весь список — только для select-ов (активные). */
  async list(): Promise<UserDto[]> {
    const rows = await this.prisma.user.findMany({
      where: { deletedAt: null },
      orderBy: { fullName: 'asc' },
      select: SELECT,
    });
    return rows.map(toDto);
  }

  async page(query: UserListQuery): Promise<Page<UserDto>> {
    const where = {
      AND: [] as Record<string, unknown>[],
    };
    if (query.q) {
      const ws = words(query.q);
      if (ws.length > 0) {
        where.AND.push({
          OR: ws.map((w) => ({
            OR: [{ fullName: contains(w) }, { email: contains(w) }],
          })),
        });
      }
    }
    if (query.role) where.AND.push({ role: query.role });
    if (query.state === 'deleted') where.AND.push({ deletedAt: { not: null } });
    else if (query.state === 'active') where.AND.push({ deletedAt: null });

    const count = this.prisma.user.count({ where });
    const rows = this.prisma.user.findMany({
      where,
      orderBy: orderBy(sortBy(query.sort, query.dir ?? 'asc'), query.dir ?? 'asc'),
      ...pageArgs(query),
      select: SELECT,
    });
    return paged(query, count, rows, toDto);
  }

  async create(body: UserCreate): Promise<UserDto> {
    const email = body.email.toLowerCase();
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing?.deletedAt) {
      throw new ConflictException('Пользователь удалён — восстановите его');
    }
    const row = await this.prisma.user.create({
      data: {
        email,
        fullName: body.fullName,
        role: body.role,
        passwordHash: await hashPassword(body.password),
        mustChangePassword: true,
      },
      select: SELECT,
    });
    const ctx = audit();
    if (ctx) {
      ctx.summary = `Создан пользователь: ${row.fullName} (${row.email})`;
      ctx.changes = {
        fullName: [null, row.fullName],
        email: [null, row.email],
        role: [null, row.role],
      };
    }
    return toDto(row);
  }

  async update(id: string, body: UserUpdate): Promise<UserDto> {
    const row = await this.findRow(id);
    const nextEmail = body.email.toLowerCase();

    // Снятие/понижение admin-роли с последнего активного администратора запрещено.
    if (row.role === 'admin' && body.role !== 'admin') {
      await this.ensureNotLastAdmin(id);
    }

    if (nextEmail !== row.email) {
      const taken = await this.prisma.user.findUnique({ where: { email: nextEmail } });
      if (taken && taken.id !== id) throw new ConflictException('Эта почта уже занята');
    }

    const updates: Record<string, unknown> = { fullName: body.fullName, role: body.role };
    if (nextEmail !== row.email) updates.email = nextEmail;

    const updated = await this.prisma.user.update({ where: { id }, data: updates, select: SELECT });

    const changes: Record<string, [unknown, unknown]> = {};
    if (row.fullName !== body.fullName) changes.fullName = [row.fullName, body.fullName];
    if (row.email !== nextEmail) changes.email = [row.email, nextEmail];
    if (row.role !== body.role) changes.role = [row.role, body.role];

    const ctx = audit();
    if (ctx) {
      ctx.summary = `Изменён пользователь: ${updated.fullName}`;
      ctx.changes = changes;
    }
    return toDto(updated);
  }

  /** Выдать новый пароль: пользователь обязан сменить его при входе. */
  async resetPassword(id: string, password: string) {
    const row = await this.findRow(id);
    await this.prisma.user.update({
      where: { id },
      data: { passwordHash: await hashPassword(password), mustChangePassword: true },
    });
    await this.sessions.revokeAllForUser(id);
    const ctx = audit();
    if (ctx) {
      ctx.summary = `Выдан новый пароль: ${row.fullName}`;
    }
  }

  async remove(id: string, actor: SessionUser) {
    if (id === actor.id) throw new ConflictException('Нельзя удалить самого себя');
    const row = await this.findRow(id);
    if (row.role === 'admin') await this.ensureNotLastAdmin(id);
    await this.prisma.user.update({
      where: { id },
      data: { deletedAt: new Date(), isActive: false },
    });
    await this.sessions.revokeAllForUser(id);
    const ctx = audit();
    if (ctx) {
      ctx.summary = `Удалён пользователь: ${row.fullName}`;
    }
  }

  async restore(id: string) {
    const row = await this.findRow(id);
    await this.prisma.user.update({
      where: { id },
      data: { deletedAt: null, isActive: true, failedLogins: 0, lockedUntil: null },
    });
    const ctx = audit();
    if (ctx) {
      ctx.summary = `Пользователь восстановлен: ${row.fullName}`;
    }
  }

  private async findRow(id: string) {
    const row = await this.prisma.user.findUnique({ where: { id } });
    if (!row) throw new NotFoundException('Пользователь не найден');
    return row;
  }

  /** Защита от «остались без администратора»: бросает 409, если это последний активный админ. */
  private async ensureNotLastAdmin(id: string) {
    const admins = await this.prisma.user.findMany({
      where: { role: 'admin', deletedAt: null },
      select: { id: true },
    });
    if (admins.length <= 1 && admins[0]?.id === id) {
      throw new ConflictException('Нельзя остаться без администратора');
    }
  }
}

/** Поле сортировки списка; у «последнего входа» пустые — в конце при любом направлении. */
function sortBy(sort: string | undefined, dir: SortDir) {
  switch (sort) {
    case 'email':
    case 'role':
    case 'createdAt':
      return { [sort]: dir };
    case 'lastLoginAt':
      return { lastLoginAt: nullsLast(dir) };
    default:
      return { fullName: dir };
  }
}
