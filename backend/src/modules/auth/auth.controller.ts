import { createHash, randomBytes } from 'node:crypto';
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  Get,
  HttpCode,
  HttpException,
  HttpStatus,
  Logger,
  Patch,
  Post,
  Req,
  Res,
  ServiceUnavailableException,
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
import { MailService } from '../../common/mail/mail.service.js';
import { PrismaService } from '../../common/prisma/prisma.service.js';
import {
  emailChangeSchema,
  loginSchema,
  PASSWORD_RESET_TTL_MINUTES,
  type PasswordChange,
  passwordChangeSchema,
  passwordForgotSchema,
  passwordResetSchema,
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

const sha256 = (value: string) => createHash('sha256').update(value).digest('hex');

/** Письмо со ссылкой на новый пароль. */
const resetMail = (fullName: string, email: string, link: string) => ({
  to: email,
  subject: 'АИД: восстановление пароля',
  text: [
    `Здравствуйте, ${fullName}!`,
    '',
    `Для ${email} запросили сброс пароля в АИД. Чтобы задать новый пароль, откройте ссылку:`,
    link,
    '',
    `Ссылка действует ${PASSWORD_RESET_TTL_MINUTES} минут и срабатывает один раз.`,
    'Если вы не запрашивали сброс, просто удалите письмо — пароль не изменится.',
  ].join('\n'),
  html: `<p>Здравствуйте, ${escapeHtml(fullName)}!</p>
<p>Для ${escapeHtml(email)} запросили сброс пароля в АИД.</p>
<p><a href="${link}">Задать новый пароль</a></p>
<p>Ссылка действует ${PASSWORD_RESET_TTL_MINUTES} минут и срабатывает один раз.<br>
Если вы не запрашивали сброс, просто удалите письмо — пароль не изменится.</p>`,
});

const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

/** Хеш для несуществующей почты: проверка идёт столько же, сколько для настоящего. */
const DUMMY_HASH = await hashPassword('dummy-password-for-timing');

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  private readonly logger = new Logger(AuthController.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionService,
    private readonly config: ConfigService<Env, true>,
    private readonly audit: AuditService,
    private readonly mail: MailService,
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

  /**
   * «Забыли пароль?»: письмо со ссылкой. Ответ одинаковый, есть такая почта или нет, —
   * по нему нельзя перебирать, кто зарегистрирован. Прежние ссылки пользователя гаснут.
   */
  // Журнал пишется явно в обработчике (запрос пишем и для неизвестной почты), интерцептор не нужен
  @NoAudit()
  @Public()
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @Post('password/forgot')
  @HttpCode(204)
  async forgotPassword(
    @Body({ schema: passwordForgotSchema }) body: z.output<typeof passwordForgotSchema>,
    @Req() req: AuthedRequest,
  ) {
    const email = body.email.trim().toLowerCase();
    const user = await this.prisma.user.findUnique({ where: { email } });
    const active = !!user && user.isActive && user.deletedAt === null;
    await this.audit.write({
      userId: user?.id ?? null,
      userName: user?.fullName ?? null,
      action: 'auth.password_reset_request',
      entity: 'auth',
      entityId: null,
      summary: active
        ? `Запрос сброса пароля: ${email}`
        : `Запрос сброса пароля для ${user ? 'удалённого или отключённого' : 'неизвестной почты'}: ${email}`,
      ip: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    });
    if (!user || !active) return;

    const token = randomBytes(32).toString('base64url');
    await this.prisma.$transaction([
      this.prisma.passwordResetToken.updateMany({
        where: { userId: user.id, usedAt: null },
        data: { usedAt: new Date() },
      }),
      this.prisma.passwordResetToken.create({
        data: {
          userId: user.id,
          tokenHash: sha256(token),
          expiresAt: new Date(Date.now() + PASSWORD_RESET_TTL_MINUTES * 60_000),
        },
      }),
    ]);
    const origin = this.config.get('FRONTEND_ORIGIN', { infer: true }).replace(/\/+$/, '');
    const link = `${origin}/reset-password?token=${token}`;
    try {
      await this.mail.send(resetMail(user.fullName, user.email, link));
    } catch (error) {
      this.logger.error(`Письмо сброса пароля не ушло: ${(error as Error).message}`);
      throw new ServiceUnavailableException(
        'Не удалось отправить письмо. Попробуйте позже или обратитесь к администратору',
      );
    }
  }

  /** Новый пароль по ссылке из письма. Ссылка гаснет, все сеансы пользователя завершаются. */
  // Журнал пишется явно в обработчике: маршрут публичный, пользователь известен только по ссылке
  @NoAudit()
  @Public()
  @Throttle({ default: { limit: 10, ttl: 60_000 } })
  @Post('password/reset')
  @HttpCode(204)
  async resetPassword(
    @Body({ schema: passwordResetSchema }) body: z.output<typeof passwordResetSchema>,
    @Req() req: AuthedRequest,
  ) {
    const invalid = new BadRequestException(
      'Ссылка недействительна или устарела. Запросите новую на странице входа',
    );
    const row = await this.prisma.passwordResetToken.findUnique({
      where: { tokenHash: sha256(body.token) },
      include: { user: true },
    });
    const now = new Date();
    if (!row || row.usedAt || row.expiresAt <= now) throw invalid;
    if (!row.user.isActive || row.user.deletedAt !== null) throw invalid;

    // Гасим ссылку условно: из двух одновременных запросов пройдёт один
    const claimed = await this.prisma.passwordResetToken.updateMany({
      where: { id: row.id, usedAt: null },
      data: { usedAt: now },
    });
    if (!claimed.count) throw invalid;
    await this.prisma.user.update({
      where: { id: row.userId },
      data: {
        passwordHash: await hashPassword(body.password),
        mustChangePassword: false,
        failedLogins: 0,
        lockedUntil: null,
      },
    });
    await this.sessions.revokeAllForUser(row.userId);
    await this.audit.write({
      userId: row.userId,
      userName: row.user.fullName,
      action: 'auth.password_reset',
      entity: 'auth',
      entityId: null,
      summary: `Пароль сброшен по ссылке из письма: ${row.user.email}`,
      ip: req.ip ?? null,
      userAgent: req.headers['user-agent'] ?? null,
    });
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
