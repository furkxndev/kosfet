import {
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { AuthGuard } from '@nestjs/passport';

/**
 * Validates a refresh token supplied in the `Authorization: Bearer` header.
 * The primary `POST /auth/refresh` route reads the token from the body instead,
 * so this guard is available for header-based refresh clients.
 */
@Injectable()
export class RefreshTokenGuard extends AuthGuard('jwt-refresh') {
  handleRequest<TUser>(
    err: unknown,
    user: TUser | false,
    _info: unknown,
    _context: ExecutionContext,
  ): TUser {
    if (err || !user) {
      if (err instanceof Error) {
        throw err;
      }
      throw new UnauthorizedException(
        'Yenileme jetonu geçersiz veya süresi dolmuş',
      );
    }
    return user;
  }
}
