import {
  type CanActivate,
  type ExecutionContext,
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  ALLOW_PENDING_PASSWORD,
  type AuthedRequest,
  IS_ADMIN_ONLY,
  IS_PUBLIC,
} from './decorators.js';
import { SESSION_COOKIE, SessionService } from './session.service.js';

/**
 * Код ошибки, когда пользователь обязан сменить пароль, а маршрут это делать не позволяет.
 * Фронт по нему открывает экран смены пароля.
 */
export const PASSWORD_CHANGE_REQUIRED = 'PASSWORD_CHANGE_REQUIRED';

/**
 * Глобальный guard: всё закрыто, кроме `@Public()`.
 * Роли: `@AdminOnly()` — только администраторам. Пока стоит mustChangePassword,
 * пускаем только к маршрутам с `@AllowWhilePasswordChange()` (/auth/me, смена пароля) и к выходу.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionService,
  ) {}

  async canActivate(context: ExecutionContext) {
    if (context.getType() !== 'http') return true;
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = context.switchToHttp().getRequest<AuthedRequest>();
    const token: unknown = req.cookies?.[SESSION_COOKIE];
    const user = typeof token === 'string' ? await this.sessions.resolve(token) : null;
    if (!user) throw new UnauthorizedException('Требуется вход');
    req.user = user;

    // Выход публичный и сюда не доходит; остальное — по метке @AllowWhilePasswordChange
    if (
      user.mustChangePassword &&
      !this.reflector.getAllAndOverride<boolean>(ALLOW_PENDING_PASSWORD, targets)
    ) {
      throw new ForbiddenException({
        message: 'Смените пароль, чтобы продолжить',
        code: PASSWORD_CHANGE_REQUIRED,
      });
    }

    if (this.reflector.getAllAndOverride<boolean>(IS_ADMIN_ONLY, targets)) {
      if (user.role !== 'admin') throw new ForbiddenException('Нужны права администратора');
    }

    return true;
  }
}
