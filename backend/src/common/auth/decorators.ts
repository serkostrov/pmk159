import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { SessionUser } from '../../contracts/index.js';

export const IS_PUBLIC = 'auth:public';
export const IS_ADMIN_ONLY = 'auth:adminOnly';
export const ALLOW_PENDING_PASSWORD = 'auth:allowPendingPassword';

/** Маршрут доступен без входа. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

/** Маршрут только для администратора. Проверяется в AuthGuard после входа. */
export const AdminOnly = () => SetMetadata(IS_ADMIN_ONLY, true);

/**
 * Маршрут доступен, пока пользователь обязан сменить пароль (mustChangePassword):
 * /auth/me и смена пароля. Остальные отвечают 403 PASSWORD_CHANGE_REQUIRED.
 */
export const AllowWhilePasswordChange = () => SetMetadata(ALLOW_PENDING_PASSWORD, true);

export type AuthedRequest = Request & { user?: SessionUser };

/** Текущий пользователь (после AuthGuard он всегда есть). */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): SessionUser => {
    const user = ctx.switchToHttp().getRequest<AuthedRequest>().user;
    if (!user) throw new Error('CurrentUser на публичном маршруте');
    return user;
  },
);
