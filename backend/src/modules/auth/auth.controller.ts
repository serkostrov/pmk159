import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Patch,
  Post,
  Req,
  Res,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Response } from 'express';
import type { z } from 'zod';
import { NoAudit } from '../../common/audit/audit.decorators.js';
import { AuditService } from '../../common/audit/audit.service.js';
import {
  AllowWhilePasswordChange,
  type AuthedRequest,
  CurrentUser,
  Public,
} from '../../common/auth/decorators.js';
import { hashPassword, verifyPassword } from '../../common/auth/password.js';
import {
  SESSION_COOKIE,
  SESSION_TTL_MS,
  SessionService,
  toSessionUser,
} from '../../common/auth/session.service.js';
import type { Env } from '../../common/config/env.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import {
  emailChangeSchema,
  loginSchema,
  type PasswordChange,
  passwordChangeSchema,
  profileUpdateSchema,
  type SessionUser,
} from '../../contracts/index.js';

/** Сколько неверных паролей подряд — и на сколько минут блокируется вход. */
export const LOCK_AFTER = 10;
export const LOCK_MINUTES = 15;

const lockedMessage = (until: Date) => {
  const minutes = Math.max(1, Math.ceil((until.getTime() - Date.now()) / 60_000));
  return `Слишком много неверных паролей. Вход заблокирован ещё на ${minutes} мин.`;
};

/** Хеш для несуществующей почты: проверка идёт столько же, сколько для настоящего. */
const DUMMY_HASH = await hashPassword('dummy-password-for-timing');

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly config: ConfigService<Env, true>,
    private readonly audit: AuditService,
  ) {}

  // Журнал пишется явно в обработчике (вход пишем и при ошибке), интерцептор не нужен
  @NoAudit()
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('login')
  @HttpCode(200)
  async login(
    @Body({ schema: loginSchema }) body: z.output<typeof loginSchema>,
    @Req() req: AuthedRequest,
    @Res({ passthrough: true }) res: Response,
  ): Promise<SessionUser> {
    const email = body.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    // Заблокирован после серии неудачных попыток — пароль даже не проверяем
    if (user?.lockedUntil && user.lockedUntil > new Date()) {
      throw new HttpException(lockedMessage(user.lockedUntil), HttpStatus.TOO_MANY_REQUESTS);
    }
    const ok = await verifyPassword(body.password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !ok || !user.isActive || user.deletedAt !== null) {
      if (user && !ok) await this.registerFailure(user.id, user.fullName, req);
      await this.audit.write({
        userId: user?.id ?? null,
        userName: user?.fullName ?? null,
        action: 'auth.login_failed',
        entity: 'auth',
        entityId: null,
        summary: !user
          ? `Вход с неизвестной почтой: ${email}`
          : ok
            ? `Вход удалённого или отключённого пользователя: ${user.email}`
            : `Неверный пароль: ${user.email}`,
        ip: req.ip ?? null,
        userAgent: req.headers['user-agent'] ?? null,
      });
      throw new UnauthorizedException('Неверная почта или пароль');
    }

    const token = await this.sessions.create(user.id, req.headers['user-agent']);
    res.cookie(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: this.config.get('COOKIE_SECURE'),
      maxAge: SESSION_TTL_MS,
      path: '/',
    });
    await this.prisma.user.update({
      where: { id: user.id },
      data: { lastLoginAt: new Date(), failedLogins: 0, lockedUntil: null },
    });
    await this.audit.write({
      userId: user.id,
      userName: user.fullName,
      action: 'auth.login',
      entity: 'auth',
      entityId: null,
      summary: `Вход в систему: ${user.email}`,
      ip: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    });
    return toSessionUser(user);
  }

  /** Неудачный вход. После LOCK_AFTER подряд — блокировка на LOCK_MINUTES. */
  private async registerFailure(userId: string, userName: string | null, req: AuthedRequest) {
    const updated = await this.prisma.user.update({
      where: { id: userId },
      data: { failedLogins: { increment: 1 } },
      select: { failedLogins: true },
    });
    if (updated.failedLogins < LOCK_AFTER) return;
    const user = await this.prisma.user.update({
      where: { id: userId },
      data: { failedLogins: 0, lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000) },
      select: { email: true },
    });
    await this.audit.write({
      userId,
      userName,
      action: 'auth.locked',
      entity: 'auth',
      entityId: null,
      summary: `Вход заблокирован на ${LOCK_MINUTES} мин.: ${user.email}`,
      ip: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    });
  }

  // Журнал пишется явно в обработчике (вход пишем и при ошибке), интерцептор не нужен
  @NoAudit()
  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout(@Req() req: AuthedRequest, @Res({ passthrough: true }) res: Response) {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    // Маршрут публичный — req.user не заполнен: узнаём, кто выходит, до отзыва сессии
    const user = typeof token === 'string' ? await this.sessions.resolve(token) : null;
    if (typeof token === 'string') await this.sessions.revoke(token);
    if (user)
      await this.audit.write({
        userId: user.id,
        userName: user.fullName,
        action: 'auth.logout',
        entity: 'auth',
        entityId: null,
        summary: `Выход из системы: ${user.email}`,
        ip: req.ip ?? null,
        userAgent: req.headers['user-agent'] ?? null,
      });
    res.clearCookie(SESSION_COOKIE, { path: '/' });
  }

  @AllowWhilePasswordChange()
  @Get('me')
  me(@CurrentUser() user: SessionUser): SessionUser {
    return user;
  }

  /** Смена пароля. Остальные устройства выходят из системы. */
  // Журнал пишется явно в обработчике (вход пишем и при ошибке), интерцептор не нужен
  @NoAudit()
  @AllowWhilePasswordChange()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('password')
  @HttpCode(204)
  async changePassword(
    @Body({ schema: passwordChangeSchema }) body: PasswordChange,
    @CurrentUser() user: SessionUser,
    @Req() req: AuthedRequest,
  ) {
    const row = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!(await verifyPassword(body.current, row.passwordHash))) {
      throw new BadRequestException('Текущий пароль указан неверно');
    }
    await this.prisma.user.update({
      where: { id: user.id },
      data: { passwordHash: await hashPassword(body.next), mustChangePassword: false },
    });
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    await this.sessions.revokeOthers(user.id, typeof token === 'string' ? token : '');
    await this.audit.write({
      userId: user.id,
      userName: user.fullName,
      action: 'auth.password_change',
      entity: 'auth',
      entityId: null,
      summary: `Смена пароля: ${user.email}`,
      ip: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    });
  }

  /** Смена ФИО в профиле. */
  // Журнал пишется явно в обработчике (вход пишем и при ошибке), интерцептор не нужен
  @NoAudit()
  @Patch('me')
  async updateProfile(
    @Body({ schema: profileUpdateSchema }) body: z.output<typeof profileUpdateSchema>,
    @CurrentUser() user: SessionUser,
    @Req() req: AuthedRequest,
  ): Promise<SessionUser> {
    const row = await this.prisma.user.update({
      where: { id: user.id },
      data: { fullName: body.fullName },
      select: { id: true, email: true, fullName: true, role: true, mustChangePassword: true },
    });
    await this.audit.write({
      userId: user.id,
      userName: user.fullName,
      action: 'user.update',
      entity: 'user',
      entityId: user.id,
      summary: `Профиль: имя «${user.fullName}» → «${body.fullName}»`,
      changes: { fullName: [user.fullName, body.fullName] },
      ip: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    });
    return toSessionUser(row);
  }

  /** Смена почты: нужен текущий пароль. */
  // Журнал пишется явно в обработчике (вход пишем и при ошибке), интерцептор не нужен
  @NoAudit()
  @Post('email')
  @HttpCode(204)
  async changeEmail(
    @Body({ schema: emailChangeSchema }) body: z.output<typeof emailChangeSchema>,
    @CurrentUser() user: SessionUser,
    @Req() req: AuthedRequest,
  ) {
    const row = await this.prisma.user.findUniqueOrThrow({ where: { id: user.id } });
    if (!(await verifyPassword(body.current, row.passwordHash))) {
      throw new BadRequestException('Текущий пароль указан неверно');
    }
    const next = body.email.trim().toLowerCase();
    if (next !== user.email) {
      const taken = await this.prisma.user.findUnique({ where: { email: next } });
      if (taken) throw new ConflictException('Эта почта уже занята');
    }
    await this.prisma.user.update({ where: { id: user.id }, data: { email: next } });
    await this.audit.write({
      userId: user.id,
      userName: user.fullName,
      action: 'auth.email_change',
      entity: 'user',
      entityId: user.id,
      summary: `Смена почты: ${user.email} → ${next}`,
      changes: { email: [user.email, next] },
      ip: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    });
  }

  /** Выйти на всех устройствах, кроме текущего. */
  // Журнал пишется явно в обработчике (вход пишем и при ошибке), интерцептор не нужен
  @NoAudit()
  @Post('logout-others')
  @HttpCode(204)
  async logoutOthers(@CurrentUser() user: SessionUser, @Req() req: AuthedRequest) {
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    await this.sessions.revokeOthers(user.id, typeof token === 'string' ? token : '');
    await this.audit.write({
      userId: user.id,
      userName: user.fullName,
      action: 'auth.logout_others',
      entity: 'auth',
      entityId: null,
      summary: 'Выход на других устройствах',
      ip: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    });
  }
}
