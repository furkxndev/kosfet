import { createParamDecorator, type ExecutionContext } from '@nestjs/common';
import type { AuthUser } from '../types/auth-user.type';

/**
 * Injects the authenticated principal placed on the request by the JWT strategy.
 *
 * ```ts
 * findMe(@CurrentUser() user: AuthUser) {}
 * findMe(@CurrentUser('id') userId: string) {}
 * ```
 */
export const CurrentUser = createParamDecorator(
  (
    key: keyof AuthUser | undefined,
    ctx: ExecutionContext,
  ): AuthUser | string | undefined => {
    const request = ctx.switchToHttp().getRequest<{ user?: AuthUser }>();
    const user = request.user as AuthUser;
    if (!user) {
      return undefined;
    }
    return key ? user[key] : user;
  },
);
