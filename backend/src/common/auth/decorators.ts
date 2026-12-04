import { createParamDecorator, type ExecutionContext, SetMetadata } from '@nestjs/common';
import type { Request } from 'express';
import type { SessionUser } from '../../contracts/index.js';

export const IS_PUBLIC = 'auth:public';

/** Маршрут доступен без входа. */
export const Public = () => SetMetadata(IS_PUBLIC, true);

export type AuthedRequest = Request & { user?: SessionUser };

/** Текущий пользователь (после AuthGuard он всегда есть). */
export const CurrentUser = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): SessionUser => {
    const user = ctx.switchToHttp().getRequest<AuthedRequest>().user;
    if (!user) throw new Error('CurrentUser на публичном маршруте');
    return user;
  },
);
